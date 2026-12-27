import * as React from 'react';
import { ArrowLeft, FileText, Loader2, Maximize2, Minimize2, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { TableEditor, TableEditorWindow } from '../components/TableEditor';
import { DocumentEditor } from '../components/DocumentEditor';
import { useToast } from '../components/Toast';
import { hasKey } from '../i18n';
import { IconButton } from '../components/IconButton';
import { ListenControls } from '../components/ListenControls';
import { Markdown } from '../components/Markdown';
import { SimpleTooltip } from '@doctiling/ui/molecules/tooltip';
import { Sheet } from '../components/Sheet';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type DocumentView } from '../lib/api';
import { citationTarget } from '../lib/citations';
import { useHash } from '../lib/router';
import { useChat } from '../lib/chat-context';
import { useIsDesktop } from '../lib/media';
import { KEY_STEP, usePanelWidth } from '../lib/panel-width';
import { ANY_DOCUMENT, useRealtime } from '../lib/realtime';
import { speakableText } from '../lib/speakable';

type Props = {
  kbId: string;
  docId: string | null;
  onClose: () => void;
  /** Back to the documents of the base (desktop: the list panel; phone: the Documents screen). */
  onBack?: () => void;
  /**
   * The person may write in this base (session access): the reader offers edit and delete. A view choice —
   * the server applies the studio's rule per document (403).
   */
  canWrite?: boolean;
};

// FR-016: the cited source in reading mode, inside the app. 403 → permission
// notice (the document may be private to someone else). On a phone it is a
// bottom sheet (dialog); from md it is a side panel next to the conversation
// (role=complementary), so the answer and its source are read together.
export function SourceSheet({ kbId, docId, onClose, onBack, canWrite = false }: Props) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [editing, setEditing] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const deleteGuard = React.useRef(false);
  React.useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
    setDeleteError(null);
  }, [docId]);
  const desktop = useIsDesktop();
  const panelRef = React.useRef<HTMLElement>(null);
  const { width, setWidth, expanded, toggleExpanded, watch } = usePanelWidth(panelRef);
  const panelShown = desktop && !!docId;
  React.useEffect(() => (panelShown ? watch() : undefined), [panelShown, watch]);
  const [dragging, setDragging] = React.useState(false);
  // Drag the left edge: the panel grows to the left. Pointer capture keeps the drag on fast moves.
  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const handle = e.currentTarget;
    handle.setPointerCapture?.(e.pointerId);
    setDragging(true);
    const move = (ev: PointerEvent) => setWidth(startWidth + (startX - ev.clientX), false);
    const end = (ev: PointerEvent) => {
      setWidth(startWidth + (startX - ev.clientX));
      setDragging(false);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };
  const onHandleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') setWidth(width + KEY_STEP);
    else if (e.key === 'ArrowRight') setWidth(width - KEY_STEP);
    else return;
    e.preventDefault();
  };
  const [doc, setDoc] = React.useState<DocumentView | null>(null);
  const [error, setError] = React.useState<'forbidden' | 'notFound' | 'failed' | null>(null);

  React.useEffect(() => {
    setDoc(null);
    setError(null);
    if (!docId) return;
    let cancelled = false;
    api
      .document(kbId, docId)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 403) setError('forbidden');
        else if (e instanceof ApiError && e.status === 404 && e.code !== 'chat_disabled') setError('notFound');
        else if (!(e instanceof ApiError && (e.status === 401 || e.code === 'chat_disabled'))) setError('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [api, kbId, docId]);

  // Spec 072: the open document follows its changes (the agent's, a job's, another member's). The
  // current copy stays on screen while the new one loads, so the reader keeps their place; a failed
  // refetch keeps what is shown.
  const [version, setVersion] = React.useState(0);
  useRealtime(api, docId ? kbId : null, (event) => {
    if (event.type === 'resync') return setVersion((v) => v + 1);
    const s = event.signal;
    if (s.kind === 'doc.changed' && s.kbId === kbId && (s.docId === docId || s.docId === ANY_DOCUMENT)) setVersion((v) => v + 1);
    // A trash or a restore is announced only as a list change: the open document checks it still exists.
    else if (s.kind === 'kb.documents' && s.kbId === kbId) setVersion((v) => v + 1);
  });
  React.useEffect(() => {
    if (!docId || version === 0) return;
    let cancelled = false;
    api
      .document(kbId, docId)
      .then((d) => {
        if (!cancelled) {
          setDoc(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        // Deleted meanwhile (the agent, a member, the trash): stop showing the old copy (owner 2026-12-03).
        // Any other failure keeps what is shown.
        if (cancelled || !(e instanceof ApiError && e.status === 404 && e.code !== 'chat_disabled')) return;
        setDoc(null);
        setError('notFound');
      });
    return () => {
      cancelled = true;
    };
  }, [api, kbId, docId, version]);

  const canEdit = canWrite && doc?.type === 'text' && !!api.documentMarkdown;
  const canEditTable = canWrite && doc?.type === 'database' && !!api.documentTable;
  const canDelete = canWrite && !!doc && !!api.deleteDocument;

  // Spec 045 FR-011 amendment 2026-12-05: to the trash after a confirmation; the server decides (403).
  const remove = async () => {
    if (!doc || !docId || deleteGuard.current || !api.deleteDocument) return;
    deleteGuard.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const { retentionDays } = await api.deleteDocument(kbId, docId);
      setConfirmDelete(false);
      push({ message: t('sourceSheet.deleted', { title: doc.title, days: retentionDays }) });
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      const key = `sourceSheet.deleteErrors.${e instanceof ApiError ? e.code : 'unknown'}`;
      setDeleteError(hasKey(language, key) ? t(key) : t('sourceSheet.deleteErrors.unknown'));
    } finally {
      deleteGuard.current = false;
      setDeleting(false);
    }
  };

  const actions = (canEdit || canEditTable || canDelete) && (
    <>
      {(canEdit || canEditTable) && (
        <IconButton label={t('sourceSheet.edit')} onClick={() => setEditing(true)} data-testid="source-edit">
          <Pencil strokeWidth={1.75} />
        </IconButton>
      )}
      {canDelete && (
        <IconButton label={t('sourceSheet.delete')} onClick={() => setConfirmDelete(true)} data-testid="source-delete">
          <Trash2 strokeWidth={1.75} />
        </IconButton>
      )}
    </>
  );

  const extras = docId ? (
    <>
      {canEdit && <DocumentEditor kbId={kbId} docId={docId} open={editing} onOpenChange={setEditing} onSaved={() => setVersion((v) => v + 1)} />}
      {canEditTable && (
        <TableEditorWindow
          kbId={kbId}
          docId={docId}
          heading={doc?.title ?? ''}
          open={editing}
          version={version}
          onOpenChange={(o) => {
            setEditing(o);
            // The reader shows the table as saved once the window closes.
            if (!o) setVersion((v) => v + 1);
          }}
        />
      )}
      <Sheet
        open={confirmDelete}
        onOpenChange={(o) => !deleting && setConfirmDelete(o)}
        heading={t('sourceSheet.deleteConfirm.title', { title: doc?.title ?? '' })}
        description={t('sourceSheet.deleteConfirm.body')}
        modal={deleting}
      >
        <div className="grid gap-2 pt-2" data-testid="source-delete-confirm">
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" className="px-4" disabled={deleting} onClick={() => setConfirmDelete(false)}>
              {t('app.cancel')}
            </Button>
            <Button variant="destructive" size="lg" className="px-4" disabled={deleting} aria-busy={deleting || undefined} onClick={() => void remove()} data-testid="source-delete-yes">
              {deleting ? <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Trash2 strokeWidth={1.75} aria-hidden="true" />}
              {t('sourceSheet.deleteConfirm.confirm')}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  ) : null;

  const subtitle = doc
    ? doc.updatedAt
      ? `${t(`sourceSheet.type.${doc.type}`)} · ${new Date(doc.updatedAt).toLocaleDateString(language === 'es' ? 'es' : 'en')}`
      : t(`sourceSheet.type.${doc.type}`)
    : undefined;

  const body = (
    <>
      {!doc && !error && (
        <p role="status" className="py-6 text-center text-muted-foreground">
          {t('sourceSheet.loading')}
        </p>
      )}
      {error && (
        <p role="alert" data-testid="source-error" className="py-6 text-center text-destructive">
          {t(`sourceSheet.${error}`)}
        </p>
      )}
      {doc &&
        (canEditTable && docId ? (
          // Owner 2026-12-06: the table reads as cards on a phone (a grid was squeezed and cut), a grid on a wide screen.
          <TableEditor kbId={kbId} docId={docId} version={version} mode="read" />
        ) : (
          <>
            {doc.markdown.trim() ? (
              <ListenControls id={`doc:${doc.id}`} text={speakableText(doc.markdown)} listenLabel={t('sourceSheet.listen')} />
            ) : (
              // QA 2026-12-07 (C11): a document with no text was a blank panel.
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center" data-testid="source-empty">
                <FileText className="mx-auto h-6 w-6 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                <p className="mt-2 text-sm text-muted-foreground">{t(canEdit ? 'sourceSheet.emptyEditable' : 'sourceSheet.empty')}</p>
                {canEdit && (
                  <Button variant="outline" size="lg" className="mt-3 gap-2" onClick={() => setEditing(true)} data-testid="source-empty-edit">
                    <Pencil strokeWidth={1.75} aria-hidden="true" />
                    {t('sourceSheet.edit')}
                  </Button>
                )}
              </div>
            )}
            {doc.blocks && doc.blocks.some((b) => b.trim()) ? (
              // Block by block when the server says where each one starts, so a cited block can be found.
              doc.blocks.map((block, i) =>
                block.trim() ? (
                  <div key={i} data-cite={`block-${i + 1}`} className="cite-target">
                    <Markdown markdown={block} />
                  </div>
                ) : null,
              )
            ) : (
              <Markdown markdown={doc.markdown} />
            )}
          </>
        ))}
    </>
  );

  // QA 2026-12-07 (C7): a citation of a block or a row opens the document on it and marks it for a moment.
  const hash = useHash();
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const loadedId = doc?.id;
  React.useEffect(() => {
    const target = citationTarget(hash);
    const root = bodyRef.current;
    if (!target || !root || !loadedId) return;
    let cleared = 0;
    let tries = 0;
    // The table of a document loads after the document itself: look again for a moment.
    const find = () => {
      const el = root.querySelector<HTMLElement>(`[data-cite="${target.kind}-${target.n}"]`);
      if (!el) {
        if (++tries < 20) cleared = window.setTimeout(find, 150);
        return;
      }
      el.scrollIntoView?.({ block: 'center' });
      el.setAttribute('data-cited', 'true');
      cleared = window.setTimeout(() => el.removeAttribute('data-cited'), 2400);
    };
    find();
    return () => window.clearTimeout(cleared);
  }, [hash, loadedId, version]);

  if (desktop) {
    if (!docId) return null;
    return (
      <aside
        ref={panelRef}
        role="complementary"
        aria-label={t('desktop.sourcePanel')}
        data-testid="source-panel"
        style={{ width }}
        className={`relative flex shrink-0 flex-col border-l border-border bg-card text-card-foreground ${dragging ? 'select-none' : ''}`}
      >
        <SimpleTooltip label={t('sourceSheet.resize')} side="left">
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('sourceSheet.resize')}
            aria-valuenow={width}
            tabIndex={0}
            data-testid="source-panel-resize"
            onPointerDown={startDrag}
            onKeyDown={onHandleKey}
            className={`absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:transition-colors hover:after:bg-primary focus-visible:after:bg-primary ${dragging ? 'after:bg-primary' : ''}`}
          />
        </SimpleTooltip>
        <div className="flex items-start justify-between gap-2 border-b border-border px-2 py-3 pr-4">
          <div className="flex min-w-0 items-start gap-1">
            {onBack && (
              <IconButton label={t('sourceSheet.backToDocuments')} onClick={onBack} data-testid="source-back">
                <ArrowLeft strokeWidth={1.75} />
              </IconButton>
            )}
            <div className="min-w-0 pl-1 pt-1">
              <h2 className="font-display text-lg font-semibold leading-tight">{doc?.title ?? t('sourceSheet.title')}</h2>
              {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center">
            {actions}
            <IconButton
              label={t(expanded ? 'sourceSheet.shrink' : 'sourceSheet.expand')}
              onClick={toggleExpanded}
              aria-pressed={expanded}
              data-testid="source-expand"
            >
              {expanded ? <Minimize2 strokeWidth={1.75} /> : <Maximize2 strokeWidth={1.75} />}
            </IconButton>
            <IconButton label={t('app.close')} tooltip={false} onClick={onClose}>
              <X strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>
        <div className="scroll-area px-4 py-4" ref={bodyRef}>{body}</div>
        {extras}
      </aside>
    );
  }

  return (
    <>
    <Sheet routed open={!!docId} onOpenChange={(o) => !o && onClose()} heading={doc?.title ?? t('sourceSheet.title')} description={subtitle}>
      {actions && <div className="-mt-1 mb-1 flex justify-end gap-1" data-testid="source-actions">{actions}</div>}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          data-testid="source-back"
          className="mb-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {t('sourceSheet.backToDocuments')}
        </button>
      )}
      <div ref={bodyRef}>{body}</div>
    </Sheet>
    {extras}
    </>
  );
}
