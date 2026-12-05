import * as React from 'react';
import { ArrowUp, BookOpen, ChevronDown, CornerDownLeft, MessageSquare, Plus, Search as SearchIcon } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { PromptComposer } from '@doctiling/ui/molecules/prompt-composer';
import { DocTypeIcon } from './DocTypeIcon';
import { NewKnowledgeBaseSheet } from './NewKnowledgeBaseSheet';
import { useLanguage } from '../i18n/use-language';
import type { DocumentListItem, KnowledgeBaseItem } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { useIsDesktop } from '../lib/media';
import { filterDocuments, loadDocuments, useDocumentsCache } from '../lib/documents';
import { navigate } from '../lib/router';
import { getPrefs, setPrefs } from '../lib/storage';
import { SHARE_PATH } from '../pwa';

export type HomeMode = 'search' | 'ask';

/** The query that `Conversation` sends on arrival (`?ask=`), then removes from the URL. */
export const ASK_PARAM = 'ask';

const MAX_RESULTS = 8;
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

type Launch = { mode?: HomeMode; text?: string; consumed: boolean };

/** Shortcut mode and shared text/link from the URL the app was launched with. */
function readLaunch(): Launch {
  if (typeof window === 'undefined') return { consumed: false };
  const params = new URLSearchParams(window.location.search);
  const sharedText = params.get('text')?.trim() ?? '';
  const sharedUrl = params.get('url')?.trim() ?? '';
  // Some apps also put the link inside `text`: keep it once.
  const joined = sharedUrl && !sharedText.includes(sharedUrl) ? [sharedText, sharedUrl].filter(Boolean).join('\n') : sharedText;
  const text = joined || params.get('title')?.trim() || undefined;
  const fromShare = window.location.pathname.endsWith(SHARE_PATH) || text !== undefined;
  const asked = params.get('mode');
  const mode: HomeMode | undefined = fromShare ? 'ask' : asked === 'ask' || asked === 'search' ? asked : undefined;
  return { mode, text, consumed: fromShare || mode !== undefined };
}

type Result =
  | { kind: 'kb'; kb: KnowledgeBaseItem }
  | { kind: 'doc'; kb: KnowledgeBaseItem; doc: DocumentListItem };

/**
 * The documents of every base, loaded through the shared cache the first time
 * search is used (one request per base, then served from the cache).
 */
function useAllDocuments(items: KnowledgeBaseItem[], enabled: boolean) {
  const { api } = useChat();
  const cache = useDocumentsCache();
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    cache.listeners.add(bump);
    return () => {
      cache.listeners.delete(bump);
    };
  }, [cache]);
  React.useEffect(() => {
    if (!enabled) return;
    for (const kb of items) void loadDocuments(cache, api, kb.id).then(bump);
  }, [enabled, items, cache, api]);
  return (kbId: string) => cache.entries.get(kbId)?.items ?? null;
}

/**
 * The prompt bar of the chat home, the same `PromptComposer` as the studio home:
 * **search** finds bases by name and documents by title among what the person
 * can read; **ask** hands the question to the chosen base's conversation.
 */
export function HomeComposer({ items, className }: { items: KnowledgeBaseItem[] | null; className?: string }) {
  const { t } = useLanguage();
  const { api, paths } = useChat();
  const [creating, setCreating] = React.useState(false);
  // The hint speaks of a keyboard (Enter, ⌘K): a phone has neither, so it stays on the desktop.
  const desktop = useIsDesktop();
  // What the launch brought: a shortcut (`?mode=ask|search`) or the share sheet
  // (`/share?title=&text=&url=`, manifest `share_target`) — read once, then dropped from the URL.
  const [launch] = React.useState(readLaunch);
  const [mode, setMode] = React.useState<HomeMode>(launch.mode ?? 'search');
  const [text, setText] = React.useState(launch.text ?? '');
  const [active, setActive] = React.useState(0);
  const [kbId, setKbId] = React.useState<string | undefined>(() => getPrefs().lastKbId);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const bases = React.useMemo(() => items ?? [], [items]);
  const selected = bases.find((k) => k.id === kbId) ?? bases[0];

  const query = text.trim();
  const searching = mode === 'search' && query.length >= 2;
  const docsOf = useAllDocuments(bases, searching);
  const results = React.useMemo<Result[]>(() => {
    if (!searching) return [];
    const q = fold(query);
    const out: Result[] = bases.filter((kb) => fold(kb.name).includes(q) || fold(kb.description ?? '').includes(q)).map((kb) => ({ kind: 'kb', kb }));
    for (const kb of bases) for (const doc of filterDocuments(docsOf(kb.id) ?? [], query)) out.push({ kind: 'doc', kb, doc });
    return out.slice(0, MAX_RESULTS);
  }, [searching, query, bases, docsOf]);
  React.useEffect(() => setActive(0), [query, mode]);

  const open = (r: Result) => {
    setPrefs({ lastKbId: r.kb.id });
    navigate(r.kind === 'kb' ? paths.conversation(r.kb.id) : paths.document(r.kb.id, r.doc.id));
  };

  const submit = () => {
    if (!query) return;
    if (mode === 'search') {
      const r = results[active];
      if (r) open(r);
      return;
    }
    if (!selected) return;
    setPrefs({ lastKbId: selected.id });
    navigate(`${paths.conversation(selected.id)}?${ASK_PARAM}=${encodeURIComponent(query)}`);
  };

  const switchMode = (m: HomeMode) => {
    setMode(m);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (step && results.length > 0) {
      e.preventDefault();
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  React.useEffect(() => {
    if (!launch.consumed) return;
    window.history.replaceState(window.history.state, '', paths.kbs());
    inputRef.current?.focus();
  }, [launch, paths]);

  // ⌘K / Ctrl+K: focus the field in search mode.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMode('search');
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const canSubmit = mode === 'search' ? results.length > 0 : query.length > 0 && !!selected;

  return (
    <>
    <PromptComposer<HomeMode>
      className={className}
      value={text}
      onValueChange={setText}
      placeholder={t(`home.${mode}.placeholder`)}
      inputRef={inputRef}
      textareaProps={{ onKeyDown, enterKeyHint: mode === 'search' ? 'search' : 'send' }}
      above={
        searching ? (
          <ul role="listbox" aria-label={t('home.search.results')} className="max-h-[40vh] overflow-y-auto border-b border-border py-1" data-testid="home-results">
            {results.length === 0 && (
              <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-muted-foreground" data-testid="home-no-match">
                <span className="min-w-0">{t('home.search.noMatch', { query })}</span>
                {/* Owner 2026-12-05: nothing found → offer to create a base with that name. */}
                {api.createKnowledgeBase && (
                  <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setCreating(true)} data-testid="home-create-kb">
                    <Plus strokeWidth={1.75} aria-hidden="true" />
                    <span className="max-w-[16rem] truncate">{t('home.search.createBase', { name: query })}</span>
                  </Button>
                )}
              </li>
            )}
            {results.map((r, i) => (
              <li key={r.kind === 'kb' ? `kb-${r.kb.id}` : `doc-${r.kb.id}-${r.doc.id}`} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => open(r)}
                  className={`flex min-h-[44px] w-full items-center gap-3 px-4 py-2 text-left ${i === active ? 'bg-muted' : ''}`}
                >
                  {r.kind === 'kb' ? (
                    <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <DocTypeIcon type={r.doc.type} className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{r.kind === 'kb' ? r.kb.name : r.doc.title}</span>
                  <span className="shrink-0 truncate text-xs text-muted-foreground">{r.kind === 'kb' ? t('home.search.base') : r.kb.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null
      }
      modes={[
        { key: 'search', label: t('home.search.tab'), icon: SearchIcon },
        { key: 'ask', label: t('home.ask.tab'), icon: MessageSquare },
      ]}
      mode={mode}
      onMode={switchMode}
      context={
        mode === 'ask' ? (
          <label className="relative inline-flex h-9 max-w-[14rem] items-center gap-2 rounded-full border border-border bg-secondary pl-3.5 pr-8 text-sm transition-colors focus-within:border-accent/60 hover:border-accent/60">
            <BookOpen className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{selected?.name ?? t('home.ask.noBases')}</span>
            <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            <select
              aria-label={t('home.ask.pickBase')}
              value={selected?.id ?? ''}
              onChange={(e) => setKbId(e.target.value)}
              disabled={bases.length === 0}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {bases.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        ) : null
      }
      // On a phone the label would push the button under the tabs: icon only there, still named.
      submitLabel={<span className="max-sm:sr-only">{t(`home.${mode}.run`)}</span>}
      submitIcon={mode === 'search' ? CornerDownLeft : ArrowUp}
      canSubmit={canSubmit}
      onSubmit={submit}
      hint={desktop ? t(`home.${mode}.hint`) : undefined}
    />
    <NewKnowledgeBaseSheet open={creating} onOpenChange={setCreating} initialName={query} />
    </>
  );
}
