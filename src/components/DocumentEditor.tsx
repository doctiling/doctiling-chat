import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Eye, Loader2, Pencil, Save, X } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { IconButton } from './IconButton';
import { Markdown } from './Markdown';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { getAutoIndex, setAutoIndex as rememberAutoIndex } from '../lib/storage';

type Props = { kbId: string; docId: string; open: boolean; onOpenChange: (open: boolean) => void; onSaved?: () => void };

type Loaded = { title: string; markdown: string; version: string };

/**
 * Web spec 045 FR-011 amendment 2026-12-05: a text document edited by hand, whole, in a full-screen window
 * (phone and desktop). The server keeps blocks and history and refuses the save (409 'conflict') when the
 * document changed since it was opened; the person then reloads it.
 */
export function DocumentEditor({ kbId, docId, open, onOpenChange, onSaved }: Props) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [loaded, setLoaded] = React.useState<Loaded | null>(null);
  const [text, setText] = React.useState('');
  const [preview, setPreview] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{ code: string; message: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  // The studio's "index automatically" device preference, shared with uploads and re-conversion.
  const [autoIndex, setAutoIndex] = React.useState(getAutoIndex);
  const guard = React.useRef(false);
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const dirty = loaded !== null && text !== loaded.markdown;

  const messageFor = React.useCallback(
    (e: unknown) => {
      const code = e instanceof ApiError ? e.code : 'unknown';
      const key = `editor.errors.${code}`;
      return { code, message: hasKey(language, key) ? t(key) : t('editor.errors.unknown') };
    },
    [language, t],
  );

  const load = React.useCallback(async () => {
    if (!api.documentMarkdown) return;
    setLoaded(null);
    setError(null);
    try {
      const doc = await api.documentMarkdown(kbId, docId);
      setLoaded(doc);
      setText(doc.markdown);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setError(messageFor(e));
    }
  }, [api, kbId, docId, messageFor]);

  React.useEffect(() => {
    if (!open) {
      setPreview(false);
      setConfirmDiscard(false);
      return;
    }
    void load();
  }, [open, load]);

  // The cursor goes to the text once it is there, not to the close button (whose tooltip covered the switch).
  React.useEffect(() => {
    if (open && loaded && !preview) textRef.current?.focus();
  }, [open, loaded, preview]);

  const save = async () => {
    if (!loaded || !dirty || guard.current || !api.saveDocumentMarkdown) return;
    guard.current = true;
    setSaving(true);
    setError(null);
    try {
      const { version, indexing } = await api.saveDocumentMarkdown(kbId, docId, text, loaded.version, autoIndex);
      setLoaded({ ...loaded, markdown: text, version });
      push({ message: indexing === 'deferred' ? t('editor.savedDeferred') : t('editor.saved') });
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setError(messageFor(e));
    } finally {
      guard.current = false;
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (dirty && !saving) setConfirmDiscard(true);
    else onOpenChange(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          ref={panelRef}
          onOpenAutoFocus={(e) => {
            // Focus stays inside the window (the panel itself) until the text loads and takes it.
            e.preventDefault();
            panelRef.current?.focus();
          }}
          onKeyDown={onKeyDown}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            requestClose();
          }}
          className="fullscreen-panel z-50 text-foreground focus:outline-none"
          data-testid="document-editor"
        >
          <header className="flex items-center gap-1 border-b border-border px-2 py-2">
            <IconButton label={t('app.close')} onClick={requestClose}>
              <X strokeWidth={1.75} />
            </IconButton>
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-display text-base font-semibold">
              {loaded?.title ?? t('editor.title')}
            </DialogPrimitive.Title>
            <IconButton
              label={preview ? t('editor.edit') : t('editor.preview')}
              onClick={() => setPreview((p) => !p)}
              aria-pressed={preview}
              disabled={!loaded}
              data-testid="editor-preview"
            >
              {preview ? <Pencil strokeWidth={1.75} /> : <Eye strokeWidth={1.75} />}
            </IconButton>
            <Button size="sm" className="min-h-[44px]" disabled={!dirty || saving} aria-busy={saving || undefined} onClick={() => void save()} data-testid="editor-save">
              {saving ? <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Save strokeWidth={1.75} aria-hidden="true" />}
              {saving ? t('editor.saving') : t('editor.save')}
            </Button>
          </header>
          <label className="flex min-h-[44px] items-center gap-3 border-b border-border px-4 py-1.5 text-sm">
            <input
              type="checkbox"
              role="switch"
              checked={autoIndex}
              onChange={(e) => {
                setAutoIndex(e.target.checked);
                rememberAutoIndex(e.target.checked);
              }}
              className="h-5 w-5"
              data-testid="editor-auto-index"
            />
            <span className="font-medium">{t('editor.autoIndex')}</span>
            {!autoIndex && <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{t('editor.autoIndexHint')}</span>}
          </label>
          {confirmDiscard && (
            <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-2 text-sm" data-testid="editor-discard">
              <span className="flex-1">{t('editor.discardQuestion')}</span>
              <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setConfirmDiscard(false)}>
                {t('editor.keepEditing')}
              </Button>
              <Button variant="destructive" size="sm" className="min-h-[44px]" onClick={() => onOpenChange(false)} data-testid="editor-discard-yes">
                {t('editor.discard')}
              </Button>
            </div>
          )}
          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-border bg-destructive/5 px-4 py-2 text-sm text-destructive" data-testid="editor-error">
              <span className="flex-1">{error.message}</span>
              {error.code === 'conflict' && (
                <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => void load()}>
                  {t('editor.reload')}
                </Button>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1">
            {!loaded && !error && (
              <div role="status" aria-label={t('app.loading')} className="flex justify-center py-10">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              </div>
            )}
            {loaded &&
              (preview ? (
                <div className="scroll-area h-full px-4 py-4 md:px-10">
                  <div className="mx-auto max-w-3xl">
                    <Markdown markdown={text} />
                  </div>
                </div>
              ) : (
                <textarea
                  ref={textRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  aria-label={t('editor.label')}
                  spellCheck
                  className="safe-bottom block h-full w-full resize-none bg-background px-4 py-4 font-mono text-[15px] leading-relaxed text-foreground outline-none md:px-10"
                  data-testid="editor-text"
                />
              ))}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
