// Minimal history router under the host's basePath (e.g. /es/chat): six
// routes and no need for a library. The host (Next) serves every path under
// basePath with the same page; this router decides what the page shows.
import * as React from 'react';
import { leaveSheetEntry } from './sheet-history';

export type PublishedKind = 'wiki' | 'chat';

export type Route =
  | { name: 'kbs' }
  | { name: 'conversation'; kbId: string; docId?: string }
  | { name: 'documents'; kbId: string }
  /** What the base publishes (its wiki, its public chat), shown inside the chat, never in another window. */
  | { name: 'published'; kbId: string; kind: PublishedKind }
  | { name: 'settings' }
  | { name: 'offline' };

const trimSlashes = (s: string) => s.replace(/\/+$/, '');

/** Path relative to basePath ('/kb/x' for '/es/chat/kb/x'); '/' when outside it. */
export function stripBasePath(pathname: string, basePath: string): string {
  const base = trimSlashes(basePath);
  if (!base) return pathname || '/';
  if (pathname === base) return '/';
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length) || '/';
  return '/';
}

export function parseRoute(pathname: string, basePath = ''): Route {
  const rel = stripBasePath(pathname, basePath);
  const parts = trimSlashes(rel).split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { name: 'kbs' };
  if (parts[0] === 'kb') {
    if (!parts[1]) return { name: 'kbs' };
    if (parts[2] === 'doc' && parts[3]) return { name: 'conversation', kbId: parts[1], docId: parts[3] };
    if (parts[2] === 'docs') return { name: 'documents', kbId: parts[1] };
    if (parts[2] === 'wiki') return { name: 'published', kbId: parts[1], kind: 'wiki' };
    if (parts[2] === 'public-chat') return { name: 'published', kbId: parts[1], kind: 'chat' };
    return { name: 'conversation', kbId: parts[1] };
  }
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'offline') return { name: 'offline' };
  return { name: 'kbs' };
}

export type Paths = {
  kbs: () => string;
  conversation: (kbId: string) => string;
  document: (kbId: string, docId: string) => string;
  documents: (kbId: string) => string;
  published: (kbId: string, kind: PublishedKind) => string;
  settings: () => string;
  offline: () => string;
};

export function makePaths(basePath: string): Paths {
  const base = trimSlashes(basePath);
  return {
    kbs: () => `${base}/kb`,
    conversation: (kbId: string) => `${base}/kb/${encodeURIComponent(kbId)}`,
    document: (kbId: string, docId: string) => `${base}/kb/${encodeURIComponent(kbId)}/doc/${encodeURIComponent(docId)}`,
    documents: (kbId: string) => `${base}/kb/${encodeURIComponent(kbId)}/docs`,
    published: (kbId: string, kind: PublishedKind) => `${base}/kb/${encodeURIComponent(kbId)}/${kind === 'wiki' ? 'wiki' : 'public-chat'}`,
    settings: () => `${base}/settings`,
    offline: () => `${base}/offline`,
  };
}

const listeners = new Set<() => void>();

export function navigate(to: string, { replace = false }: { replace?: boolean } = {}) {
  leaveSheetEntry((onSheet) => {
    if (replace || onSheet) window.history.replaceState(null, '', to);
    else window.history.pushState(null, '', to);
    for (const l of listeners) l();
  });
}

/** The fragment of the current address (`#block-3`), following in-app navigation: where a citation points inside a document. */
export function useHash(): string {
  const subscribe = React.useCallback((cb: () => void) => {
    listeners.add(cb);
    window.addEventListener('popstate', cb);
    window.addEventListener('hashchange', cb);
    return () => {
      listeners.delete(cb);
      window.removeEventListener('popstate', cb);
      window.removeEventListener('hashchange', cb);
    };
  }, []);
  return React.useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
}

export function useRoute(basePath: string): Route {
  const subscribe = React.useCallback((cb: () => void) => {
    listeners.add(cb);
    window.addEventListener('popstate', cb);
    return () => {
      listeners.delete(cb);
      window.removeEventListener('popstate', cb);
    };
  }, []);
  const pathname = React.useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => basePath,
  );
  return React.useMemo(() => parseRoute(pathname, basePath), [pathname, basePath]);
}
