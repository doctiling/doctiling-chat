// The search of the chat home: bases by name and documents by title among what the person can read.
import * as React from 'react';
import type { DocumentListItem, KnowledgeBaseItem } from './api';
import { useChat } from './chat-context';
import { filterDocuments, loadDocuments, useDocumentsCache } from './documents';
import { navigate } from './router';
import { setPrefs } from './storage';

const MAX_RESULTS = 8;
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export type HomeResult =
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

/** `query` already trimmed; under two letters there is no search. */
export function useHomeSearch(bases: KnowledgeBaseItem[], query: string): { searching: boolean; results: HomeResult[] } {
  const searching = query.length >= 2;
  const docsOf = useAllDocuments(bases, searching);
  const results = React.useMemo<HomeResult[]>(() => {
    if (!searching) return [];
    const q = fold(query);
    const out: HomeResult[] = bases.filter((kb) => fold(kb.name).includes(q) || fold(kb.description ?? '').includes(q)).map((kb) => ({ kind: 'kb', kb }));
    for (const kb of bases) for (const doc of filterDocuments(docsOf(kb.id) ?? [], query)) out.push({ kind: 'doc', kb, doc });
    return out.slice(0, MAX_RESULTS);
  }, [searching, query, bases, docsOf]);
  return { searching, results };
}

export function useOpenResult(): (r: HomeResult) => void {
  const { paths } = useChat();
  return (r) => {
    setPrefs({ lastKbId: r.kb.id });
    navigate(r.kind === 'kb' ? paths.conversation(r.kb.id) : paths.document(r.kb.id, r.doc.id));
  };
}
