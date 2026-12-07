import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { IconButton } from './IconButton';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type ChatTable, type ChatTableColumn, type ChatTableEdit } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { useIsDesktop } from '../lib/media';

type Props = {
  kbId: string;
  docId: string;
  version?: number;
  /** `read`: the reader's view of the table (no fields); `edit` (default): cells, add and delete rows. */
  mode?: 'read' | 'edit';
};

/** One cell's input, by column type; a change is saved when the field is left (or at once for a pick). */
function CellInput({
  column,
  value,
  label,
  onCommit,
  disabled,
}: {
  column: ChatTableColumn;
  value: string;
  label: string;
  onCommit: (next: string) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const commit = (next: string) => {
    if (next !== value) onCommit(next);
  };
  const base = 'w-full min-h-[40px] rounded-md border border-transparent bg-transparent px-2 text-sm hover:border-border focus:border-ring focus:outline-none';
  if (column.type === 'category' && column.options?.length && !column.multiple) {
    return (
      <select aria-label={label} className={base} value={draft} disabled={disabled} onChange={(e) => (setDraft(e.target.value), commit(e.target.value))}>
        <option value="" />
        {column.options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  if (column.type === 'boolean') {
    const on = /^(true|1|yes|sí|si|x|✓)$/i.test(draft);
    return (
      <input
        type="checkbox"
        aria-label={label}
        className="h-5 w-5"
        checked={on}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.checked ? 'true' : 'false';
          setDraft(next);
          commit(next);
        }}
      />
    );
  }
  const type = column.type === 'number' || column.type === 'progress' ? 'number' : column.type === 'date' ? 'date' : 'text';
  return (
    <input
      type={type}
      aria-label={label}
      className={base}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setDraft(value);
      }}
    />
  );
}

/**
 * Owner 2026-12-05: a table document edited from the chat — change a cell (saved when you leave it), add a row,
 * remove a row with a confirmation. Columns are the studio's. The server answers the table as it persisted.
 */
export function TableEditor({ kbId, docId, version = 0, mode = 'edit' }: Props) {
  const { t, language } = useLanguage();
  // Owner 2026-12-06: on a phone a grid of columns was squeezed and cut; each row is a card there.
  const desktop = useIsDesktop();
  const { api } = useChat();
  const { push } = useToast();
  const [table, setTable] = React.useState<ChatTable | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [confirmRow, setConfirmRow] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const guard = React.useRef(false);

  React.useEffect(() => {
    if (!api.documentTable) return;
    let cancelled = false;
    api
      .documentTable(kbId, docId)
      .then((tb) => !cancelled && (setTable(tb), setFailed(false)))
      .catch((e: unknown) => {
        if (!cancelled && !(e instanceof ApiError && e.status === 401)) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api, kbId, docId, version]);

  const errorText = (e: unknown) => {
    const key = `tableEditor.errors.${e instanceof ApiError ? e.code : 'unknown'}`;
    return hasKey(language, key) ? t(key) : t('tableEditor.errors.unknown');
  };

  const run = async (edit: ChatTableEdit): Promise<boolean> => {
    if (!api.editDocumentTable || guard.current) return false;
    guard.current = true;
    setBusy(true);
    try {
      setTable(await api.editDocumentTable(kbId, docId, edit));
      return true;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) push({ message: errorText(e), kind: 'error' });
      return false;
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };

  if (failed) {
    return (
      <p role="alert" className="py-4 text-center text-sm text-destructive" data-testid="table-editor-error">
        {t('tableEditor.loadFailed')}
      </p>
    );
  }
  if (!table) {
    return (
      <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
      </div>
    );
  }

  const readOnly = table.locked || mode === 'read';
  const hasDraft = Object.values(draft).some((v) => v.trim() !== '');
  const addRow = async () => {
    if (!hasDraft) return;
    const values = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim() !== ''));
    if (await run({ kind: 'append', values })) setDraft({});
  };
  const deleteControls = (rowId: string, label: string) =>
    confirmRow === rowId ? (
      <span className="inline-flex items-center gap-1">
        <Button
          variant="destructive"
          size="sm"
          className="min-h-[36px]"
          disabled={busy}
          onClick={async () => {
            if (await run({ kind: 'delete', rowIds: [rowId] })) setConfirmRow(null);
          }}
          data-testid="table-row-delete-yes"
        >
          {t('tableEditor.deleteYes')}
        </Button>
        <Button variant="ghost" size="sm" className="min-h-[36px]" onClick={() => setConfirmRow(null)}>
          {t('tableEditor.deleteNo')}
        </Button>
      </span>
    ) : (
      <IconButton label={label} onClick={() => setConfirmRow(rowId)} disabled={busy} data-testid="table-row-delete">
        <Trash2 strokeWidth={1.75} />
      </IconButton>
    );
  const shown = (c: ChatTableColumn, value: string) =>
    c.type === 'boolean' ? (/^(true|1|yes|sí|si|x|✓)$/i.test(value) ? '✓' : '') : value;

  if (!desktop) {
    return (
      <div data-testid="table-editor" data-layout="cards" aria-busy={busy || undefined} className="space-y-3">
        {table.locked && mode === 'edit' && (
          <p role="note" className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground" data-testid="table-locked">
            {t('tableEditor.locked')}
          </p>
        )}
        {table.rows.length === 0 && (
          <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground" data-testid="table-empty">
            {readOnly ? t('tableEditor.emptyRead') : t('tableEditor.empty')}
          </p>
        )}
        <ul className="space-y-3">
          {table.rows.map((row, ri) => (
            <li key={row.id} className="rounded-xl border border-border bg-card p-3" data-testid="table-row" data-cite={`row-${ri + 1}`}>
              <div className="mb-1 flex min-h-[36px] items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{t('tableEditor.rowLabel', { row: ri + 1 })}</span>
                {!readOnly && deleteControls(row.id, t('tableEditor.deleteRow', { row: ri + 1 }))}
              </div>
              <dl className="space-y-2">
                {table.columns.map((c) => (
                  <div key={c.name}>
                    <dt className="text-xs text-muted-foreground">{c.name}</dt>
                    <dd className="min-h-[24px] text-[15px]">
                      {readOnly ? (
                        shown(c, row.values[c.name] ?? '') || <span className="text-muted-foreground">—</span>
                      ) : (
                        <CellInput
                          column={c}
                          value={row.values[c.name] ?? ''}
                          label={t('tableEditor.cell', { column: c.name, row: ri + 1 })}
                          disabled={busy}
                          onCommit={(next) => void run({ kind: 'update', rowId: row.id, values: { [c.name]: next } })}
                        />
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        {!readOnly && (
          <section className="rounded-xl border border-dashed border-border p-3" data-testid="table-new-row" aria-label={t('tableEditor.newRow')}>
            <h3 className="mb-1 text-xs font-medium uppercase tracking-widest text-muted-foreground">{t('tableEditor.newRow')}</h3>
            <div className="space-y-2">
              {table.columns.map((c) => (
                <label key={c.name} className="block">
                  <span className="text-xs text-muted-foreground">{c.name}</span>
                  <CellInput
                    column={c}
                    value={draft[c.name] ?? ''}
                    label={t('tableEditor.newCell', { column: c.name })}
                    disabled={busy}
                    onCommit={(next) => setDraft((d) => ({ ...d, [c.name]: next }))}
                  />
                </label>
              ))}
            </div>
            <Button size="lg" className="mt-3 w-full gap-2" disabled={busy || !hasDraft} onClick={() => void addRow()} data-testid="table-add-row">
              <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              {t('tableEditor.addRow')}
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">{t('tableEditor.hint')}</p>
          </section>
        )}
      </div>
    );
  }

  return (
    <div data-testid="table-editor" aria-busy={busy || undefined}>
      {table.locked && mode === 'edit' && (
        <p role="note" className="mb-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground" data-testid="table-locked">
          {t('tableEditor.locked')}
        </p>
      )}
      <div className="scroll-area overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="bg-muted/50">
              {table.columns.map((c) => (
                <th key={c.name} scope="col" className="border-b border-border px-2 py-2 text-left font-semibold">
                  {c.name}
                </th>
              ))}
              {!readOnly && <th className="w-12 border-b border-border" aria-label={t('tableEditor.actions')} />}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => (
              <tr key={row.id} className="border-b border-border last:border-b-0" data-testid="table-row" data-cite={`row-${ri + 1}`}>
                {table.columns.map((c) => (
                  <td key={c.name} className="px-1 py-0.5 align-middle">
                    {mode === 'read' ? (
                      <span className="block px-2 py-1.5">{shown(c, row.values[c.name] ?? '')}</span>
                    ) : (
                    <CellInput
                      column={c}
                      value={row.values[c.name] ?? ''}
                      label={t('tableEditor.cell', { column: c.name, row: ri + 1 })}
                      disabled={readOnly || busy}
                      onCommit={(next) => void run({ kind: 'update', rowId: row.id, values: { [c.name]: next } })}
                    />
                    )}
                  </td>
                ))}
                {!readOnly && (
                  <td className="px-1 text-right">
                    {deleteControls(row.id, t('tableEditor.deleteRow', { row: ri + 1 }))}
                  </td>
                )}
              </tr>
            ))}
            {table.rows.length === 0 && (
              <tr>
                <td colSpan={table.columns.length + (readOnly ? 0 : 1)} className="px-3 py-4 text-center text-muted-foreground" data-testid="table-empty">
                  {readOnly ? t('tableEditor.emptyRead') : t('tableEditor.empty')}
                </td>
              </tr>
            )}
            {!readOnly && (
              <tr className="border-t border-border bg-muted/20" data-testid="table-new-row">
                {table.columns.map((c) => (
                  <td key={c.name} className="px-1 py-0.5">
                    <CellInput
                      column={c}
                      value={draft[c.name] ?? ''}
                      label={t('tableEditor.newCell', { column: c.name })}
                      disabled={busy}
                      onCommit={(next) => setDraft((d) => ({ ...d, [c.name]: next }))}
                    />
                  </td>
                ))}
                <td className="px-1 text-right">
                  <IconButton
                    label={t('tableEditor.addRow')}
                    disabled={busy}
                    onClick={() => void addRow()}
                    data-testid="table-add-row"
                  >
                    <Plus strokeWidth={1.75} />
                  </IconButton>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && <p className="mt-2 text-xs text-muted-foreground">{t('tableEditor.hint')}</p>}
    </div>
  );
}

/**
 * Owner 2026-12-06: like a text document, a table is read in the reader and edited after the pencil, in a
 * full-screen window (phone and desktop) where the columns have room.
 */
export function TableEditorWindow({
  kbId,
  docId,
  heading,
  open,
  onOpenChange,
  version = 0,
}: Props & { heading: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* Its own overlay carries its own scroll lock. Without it the lock of the sheet underneath (the document on
            a phone) stayed in charge and cancelled every scroll inside this window (owner report 2026-12-06). */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background" data-testid="table-editor-overlay" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          tabIndex={-1}
          // The panel takes the focus, not "Close" (its tooltip covered the table on a phone).
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement | null)?.focus();
          }}
          className="fullscreen-panel z-50 text-foreground focus:outline-none"
          data-testid="table-editor-window"
        >
          <header className="flex items-center gap-1 border-b border-border px-2 py-2">
            <IconButton label={t('app.close')} onClick={() => onOpenChange(false)} data-testid="table-editor-close">
              <X strokeWidth={1.75} />
            </IconButton>
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-display text-base font-semibold">{heading}</DialogPrimitive.Title>
          </header>
          <div className="scroll-area safe-bottom min-h-0 flex-1 px-3 py-4 md:px-8">{open && <TableEditor kbId={kbId} docId={docId} version={version} />}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
