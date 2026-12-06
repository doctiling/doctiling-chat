// Local storage of the chat: preferences only (last opened base, iOS hint
// dismissed, list grouping, tour seen). There is no token — the studio session cookie is the session —
// and nothing of business is stored here: the offline copy of what the person read lives in the
// service worker's cache (FR-023 amended 2026-12-05), dropped at sign-out. Every access is wrapped: private mode, blocked storage and old
// browsers must never crash the app.

export const PREFS_KEY = 'doctiling-chat:prefs';

export type Prefs = {
  /** A language chosen here that the account has not stored yet (offline); sent on the next start. */
  pendingLocale?: 'es' | 'en';
  lastKbId?: string;
  iosHintDismissed?: boolean;
  /** How the base list is shown: flat (default) or grouped by the person's access. */
  groupBy?: 'none' | 'access';
  /** Voice mode: read each new agent reply aloud as it arrives. */
  voiceReplies?: boolean;
  /** Where a phone should land: the chat (default) or the studio. The studio reads it on the same origin. */
  entry?: 'chat' | 'studio';
  /** Chat tours finished or skipped on this device (`home`, `conversation`); Settings starts them again. */
  toursDone?: string[];
  /** Desktop: the base list column hidden (owner 2026-12-05); a rail at the left brings it back. */
  sidebarCollapsed?: boolean;
};

function localGet<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function localSet(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: the preference simply does not survive a reload */
  }
}

/**
 * The studio's "index automatically" device preference (same origin, same key): one choice for uploads,
 * re-conversion and the chat's manual editor. Starts on; only an explicit "off" turns it off.
 */
const AUTO_INDEX_KEY = 'doctiling:upload-auto-index';

export function getAutoIndex(): boolean {
  try {
    return window.localStorage.getItem(AUTO_INDEX_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setAutoIndex(on: boolean) {
  try {
    window.localStorage.setItem(AUTO_INDEX_KEY, String(on));
  } catch {
    /* not remembered; this save still honours the choice */
  }
}

export function getPrefs(): Prefs {
  return localGet<Prefs>(PREFS_KEY) ?? {};
}

export function setPrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...getPrefs(), ...patch };
  localSet(PREFS_KEY, next);
  return next;
}
