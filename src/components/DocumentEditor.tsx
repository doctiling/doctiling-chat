import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, Code2, LayoutList, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { IconButton } from './IconButton';
import { Markdown } from './Markdown';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { getAutoIndex, setAutoIndex as rememberAutoIndex } from '../lib/storage';
import { useRenderEditor } from '../lib/render-editor';

type Props = { kbId: string; docId: string; open: boolean; onOpenChange: (open: boolean) => void; onSaved?: () => void };

type Loaded = { title: string; markdown: string; version: string };
type Block = { key: string; text: string };

let blockSeq = 0;
const toBlocks = (texts: string[]): Block[] => texts.map((text) => ({ key: `b${++blockSeq}`, text }));
const joinBlocks = (blocks: Block[]) =>
  blocks
    .map((b) => b.text.trim())
    .filter(Boolean)
    .join('\n\n');

/**
 * The studio's rule, close enough for the screen: a new block at every H1–H3 outside a code fence. The server
 * splits again on save (and keeps every block whose text did not change), so a slightly different cut here only
 * moves where the next edit starts.
 */
export function splitMarkdownBlocks(markdown: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let fence = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && /^#{1,3}\s/.test(line) && cur.join('\n').trim()) {
      out.push(cur.join('\n').trim());
      cur = [];
    }
    cur.push(line);
  }
  if (cur.join('\n').trim()) out.push(cur.join('\n').trim());
  return out;
}

/**
 * A block's text area: proportional type, grows with its text up to about half the screen, then scrolls inside.
 * Owner 2026-12-06 (phone): an uncapped field of a long block was taller than the screen; with the keyboard up the
 * finger was caught in it and nothing could scroll. Growing keeps the editor's scroll where it was.
 */
function BlockText({ value, onChange, label, onDone }: { value: string; onChange: (v: string) => void; label: string; onDone: () => void }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scroller = el.closest('.scroll-area');
    const top = scroller?.scrollTop ?? 0;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
    if (scroller) scroller.scrollTop = top;
  }, [value]);
  React.useEffect(() => ref.current?.focus(), []);
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onDone();
        }
      }}
      aria-label={label}
      spellCheck
      rows={3}
      className="block max-h-[50dvh] w-full resize-none overflow-y-auto overscroll-contain rounded-lg border border-ring bg-background px-3 py-2 text-[16px] leading-relaxed text-foreground outline-none"
      data-testid="block-text"
    />
  );
}

/**
 * QA 2026-12-07 (C8): tapping a block opened the studio's editor without the caret in it — a second tap was needed
 * to write. The editor is the host's and mounts on its own time, so its editable area is looked for until it shows.
 */
function RichEditorFocus({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    let tries = 0;
    let timer = 0;
    const focus = () => {
      const root = ref.current;
      if (!root) return;
      if (root.contains(document.activeElement) && document.activeElement !== root) return;
      const field = root.querySelector<HTMLElement>('[contenteditable="true"], textarea, input:not([type="hidden"])');
      if (field) field.focus();
      else if (++tries < 20) timer = window.setTimeout(focus, 50);
    };
    focus();
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div ref={ref} className="min-w-0" data-testid="block-rich-editor">
      {children}
    </div>
  );
}

/**
 * Web spec 045 FR-011 amendment 2026-12-05: a text document edited by hand in a full-screen window (phone and
 * desktop). Owner 2026-12-06: it is edited block by block, like the studio — each block reads as text and turns
 * into a field when tapped; "+" adds one between two, the bin removes one. The whole Markdown stays one tap away.
 * The server keeps every block whose text did not change (with its vectors and history) and refuses the save
 * (409 'conflict') when the document changed since it was opened; the person then reloads it.
 */
export function DocumentEditor({ kbId, docId, open, onOpenChange, onSaved }: Props) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const renderEditor = useRenderEditor();
  const [loaded, setLoaded] = React.useState<Loaded | null>(null);
  const [text, setText] = React.useState('');
  const [blocks, setBlocks] = React.useState<Block[]>([]);
  const [mode, setMode] = React.useState<'blocks' | 'markdown'>('blocks');
  const [active, setActive] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<{ code: string; message: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  // The studio's "index automatically" device preference, shared with uploads and re-conversion.
  const [autoIndex, setAutoIndex] = React.useState(getAutoIndex);
  const guard = React.useRef(false);
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const current = mode === 'blocks' ? joinBlocks(blocks) : text;
  const dirty = loaded !== null && current !== loaded.markdown;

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
      setBlocks(toBlocks(doc.blocks?.length ? doc.blocks : splitMarkdownBlocks(doc.markdown)));
      setActive(null);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setError(messageFor(e));
    }
  }, [api, kbId, docId, messageFor]);

  React.useEffect(() => {
    if (!open) {
      setMode('blocks');
      setActive(null);
      setConfirmDiscard(false);
      return;
    }
    void load();
  }, [open, load]);

  // The cursor goes to the text once it is there, not to the close button (whose tooltip covered the switch).
  React.useEffect(() => {
    if (open && loaded && mode === 'markdown') textRef.current?.focus();
  }, [open, loaded, mode]);

  const switchMode = () => {
    if (mode === 'blocks') {
      setText(joinBlocks(blocks));
      setMode('markdown');
    } else {
      setBlocks(toBlocks(splitMarkdownBlocks(text)));
      setMode('blocks');
    }
    setActive(null);
  };
  const editBlock = (key: string, value: string) => setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, text: value } : b)));
  const insertAfter = (index: number) => {
    const [fresh] = toBlocks(['']);
    if (!fresh) return;
    setBlocks((bs) => [...bs.slice(0, index + 1), fresh, ...bs.slice(index + 1)]);
    setActive(fresh.key);
  };
  const removeBlock = (key: string) => {
    setBlocks((bs) => bs.filter((b) => b.key !== key));
    setActive(null);
  };

  const save = async () => {
    if (!loaded || !dirty || guard.current || !api.saveDocumentMarkdown) return;
    guard.current = true;
    setSaving(true);
    setError(null);
    try {
      const { version, indexing } = await api.saveDocumentMarkdown(kbId, docId, current, loaded.version, autoIndex);
      setLoaded({ ...loaded, markdown: current, version });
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
        {/* Its own overlay carries its own scroll lock. Without it the lock of the sheet underneath (the document on
            a phone) stayed in charge and cancelled every scroll inside this window (owner report 2026-12-06). */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background" data-testid="document-editor-overlay" />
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
              label={mode === 'blocks' ? t('editor.markdownMode') : t('editor.blocksMode')}
              onClick={switchMode}
              aria-pressed={mode === 'markdown'}
              disabled={!loaded}
              data-testid="editor-mode"
            >
              {mode === 'blocks' ? <Code2 strokeWidth={1.75} /> : <LayoutList strokeWidth={1.75} />}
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
              (mode === 'blocks' ? (
                <div className="scroll-area safe-bottom h-full overflow-x-hidden px-2 py-4 sm:px-3 md:px-10">
                  <ol className="mx-auto max-w-3xl space-y-1" aria-label={t('editor.blocksLabel')} data-testid="editor-blocks">
                    {blocks.map((block, i) => (
                      <li key={block.key} className="group" data-testid="editor-block">
                        {/* On a phone the number sits above the block, so the block gets the whole width (owner report
                            2026-12-06: a column of numbers plus margins left the editor two thirds of the screen). */}
                        <div className="flex flex-col sm:flex-row sm:items-start sm:gap-2">
                          <span aria-hidden className="px-1 font-mono text-[11px] text-muted-foreground sm:w-8 sm:shrink-0 sm:px-0 sm:pt-2 sm:text-right">
                            #{i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            {active === block.key ? (
                              <div className="space-y-1">
                                {/* Above the field, so they stay in sight with the keyboard up. */}
                                <div className="flex justify-end gap-1">
                                  <IconButton label={t('editor.removeBlock')} onClick={() => removeBlock(block.key)} data-testid="block-remove">
                                    <Trash2 strokeWidth={1.75} />
                                  </IconButton>
                                  <IconButton label={t('editor.blockDone')} onClick={() => setActive(null)} data-testid="block-done">
                                    <Check strokeWidth={1.75} />
                                  </IconButton>
                                </div>
                                {renderEditor ? (
                                  // The studio's editor, lent by the host: formatted text, no Markdown in sight.
                                  <RichEditorFocus>
                                    {renderEditor({ value: block.text, onChange: (v) => editBlock(block.key, v), language, label: t('editor.blockLabel', { n: i + 1 }) })}
                                  </RichEditorFocus>
                                ) : (
                                  <BlockText value={block.text} onChange={(v) => editBlock(block.key, v)} onDone={() => setActive(null)} label={t('editor.blockLabel', { n: i + 1 })} />
                                )}
                              </div>
                            ) : (
                              // A div, not a button: the block renders headings and lists, which a button may not contain.
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => setActive(block.key)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActive(block.key);
                                  }
                                }}
                                aria-label={t('editor.editBlock', { n: i + 1 })}
                                className="block w-full min-w-0 cursor-text overflow-x-auto rounded-lg border border-dashed border-transparent px-3 py-1 text-left hover:border-border hover:bg-muted/40 focus-visible:border-ring focus-visible:outline-none"
                                data-testid="block-view"
                              >
                                {block.text.trim() ? <Markdown markdown={block.text} /> : <span className="text-sm text-muted-foreground">{t('editor.emptyBlock')}</span>}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex justify-center opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <IconButton label={t('editor.addBlock')} onClick={() => insertAfter(i)} data-testid="block-add" className="h-8 w-8">
                            <Plus strokeWidth={1.75} />
                          </IconButton>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {blocks.length === 0 && (
                    <div className="flex justify-center">
                      <Button variant="outline" size="sm" className="min-h-[44px] gap-1" onClick={() => insertAfter(-1)} data-testid="block-add">
                        <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        {t('editor.addBlock')}
                      </Button>
                    </div>
                  )}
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
