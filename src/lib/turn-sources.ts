import type { Activity, ActivitySource } from './api';
import { citedDocumentIds } from './citations';

/** The documents a turn read, once each, in the order read. */
export function turnSources(activity: Activity[] | undefined): ActivitySource[] {
  const byId = new Map<string, ActivitySource>();
  for (const step of activity ?? []) for (const src of step.sources ?? []) if (!byId.has(src.id)) byId.set(src.id, src);
  return [...byId.values()];
}

/**
 * QA 2026-12-07 (owner decision): an answer built on what an earlier turn read cites documents this turn never
 * opened, and showed no "Sources" chips. The cited documents that the base knows join the sources, in citation order.
 */
export function withCitedSources(text: string, read: ActivitySource[], titleFor?: (id: string) => string | undefined): ActivitySource[] {
  if (!titleFor) return read;
  const known = new Set(read.map((s) => s.id));
  const extra: ActivitySource[] = [];
  for (const id of citedDocumentIds(text)) {
    if (known.has(id)) continue;
    const title = titleFor(id);
    if (!title) continue;
    known.add(id);
    extra.push({ id, title });
  }
  return extra.length ? [...read, ...extra] : read;
}

/** doctiling-web spec 082 US5 (FR-014): what the answer cites, and the rest it only read. No citation → all are sources. */
export function splitSources(text: string, sources: ActivitySource[]): { cited: ActivitySource[]; consulted: ActivitySource[] } {
  const ids = new Set(citedDocumentIds(text));
  const cited = sources.filter((s) => ids.has(s.id));
  if (cited.length === 0) return { cited: sources, consulted: [] };
  return { cited, consulted: sources.filter((s) => !ids.has(s.id)) };
}
