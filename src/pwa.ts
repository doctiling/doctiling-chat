// PWA surface of the chat (spec 045 FR-021, FR-023, FR-024), pure and DOM-free:
// the host (doctiling-web) serves what these functions return from its own
// route handlers (`/{locale}/chat/manifest.webmanifest`, `/{locale}/chat/sw.js`,
// the offline page) and copies `public/icons/*` next to them.

import type { Language } from './i18n';

/** Mirror of @doctiling/brand lightColors (tests assert the parity). */
export const CHAT_THEME_COLOR = '#798A75';
export const CHAT_BACKGROUND_COLOR = '#FBFAF9';

const COPY = {
  en: {
    description: "Ask your organisation's knowledge bases from your phone.",
    offlineTitle: 'No connection',
    offlineLead: 'Doctiling Chat needs a connection to your organisation.',
    offlineBody: 'Open it once with a connection and it will show what you last saw while offline.',
    retry: 'Retry',
    shortcutAsk: 'Ask',
    shortcutSearch: 'Search',
    shortcutSettings: 'Settings',
  },
  es: {
    description: 'Pregunta a las bases de conocimiento de tu organización desde el teléfono.',
    offlineTitle: 'Sin conexión',
    offlineLead: 'Doctiling Chat necesita conexión con tu organización.',
    offlineBody: 'Ábrelo una vez con conexión y, sin red, mostrará lo último que viste.',
    retry: 'Reintentar',
    shortcutAsk: 'Preguntar',
    shortcutSearch: 'Buscar',
    shortcutSettings: 'Ajustes',
  },
} as const satisfies Record<Language, Record<string, string>>;

const trimSlashes = (s: string) => s.replace(/\/+$/, '');
const ensureSlash = (s: string) => (s.endsWith('/') ? s : `${s}/`);

export type ManifestOptions = {
  /** Where the installed app opens, e.g. `/es/chat`. */
  startUrl: string;
  /** Navigation scope of the installed app, e.g. `/es/chat/` (FR-021). Also the manifest `id`. */
  scope: string;
  /** URL prefix of the copied icons, e.g. `/chat/icons` (default). */
  iconsBase?: string;
};

export type WebManifest = {
  id: string;
  name: string;
  short_name: string;
  description: string;
  scope: string;
  start_url: string;
  display: 'standalone';
  orientation: 'portrait';
  background_color: string;
  theme_color: string;
  lang: Language;
  dir: 'ltr';
  launch_handler: { client_mode: 'navigate-existing' };
  icons: Array<{ src: string; sizes: string; type: 'image/png'; purpose: 'any' | 'maskable' }>;
  /** Long-press on the icon: open the home in a mode, or Settings. */
  shortcuts: Array<{ name: string; short_name: string; url: string; icons: Array<{ src: string; sizes: string; type: 'image/png' }> }>;
  /**
   * "Share → Doctiling Chat" from another app: text and links land in the home's Ask
   * mode, prefilled (`SHARE_PATH`). GET only: nothing is uploaded, nothing stored.
   */
  share_target: { action: string; method: 'GET'; params: { title: string; text: string; url: string } };
};

/** Path under the start URL that receives the share sheet (the home reads its params). */
export const SHARE_PATH = '/share';

export function manifestFor(locale: Language, { startUrl, scope, iconsBase = '/chat/icons' }: ManifestOptions): WebManifest {
  const scoped = ensureSlash(scope);
  const icons = trimSlashes(iconsBase);
  const start = trimSlashes(startUrl);
  const shortcutIcon = [{ src: `${icons}/icon-192.png`, sizes: '192x192', type: 'image/png' as const }];
  return {
    id: scoped,
    name: 'Doctiling Chat',
    short_name: 'Chat',
    description: COPY[locale].description,
    scope: scoped,
    start_url: startUrl,
    display: 'standalone',
    orientation: 'portrait',
    background_color: CHAT_BACKGROUND_COLOR,
    theme_color: CHAT_THEME_COLOR,
    lang: locale,
    dir: 'ltr',
    launch_handler: { client_mode: 'navigate-existing' },
    icons: [
      { src: `${icons}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${icons}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${icons}/maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: `${icons}/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: COPY[locale].shortcutAsk, short_name: COPY[locale].shortcutAsk, url: `${start}/kb?mode=ask`, icons: shortcutIcon },
      { name: COPY[locale].shortcutSearch, short_name: COPY[locale].shortcutSearch, url: `${start}/kb?mode=search`, icons: shortcutIcon },
      { name: COPY[locale].shortcutSettings, short_name: COPY[locale].shortcutSettings, url: `${start}/settings`, icons: shortcutIcon },
    ],
    share_target: { action: `${start}${SHARE_PATH}`, method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  };
}

export type ServiceWorkerOptions = {
  /** Scope the worker is registered with, e.g. `/es/chat/`. Navigations outside it are left alone. */
  scope: string;
  /** Static page served by the host for the navigation fallback, e.g. `/es/chat/offline.html`. */
  offlineUrl: string;
  /** Package version: every release gets its own caches. */
  version: string;
  /** Extra URLs to precache at install (icons, manifest). The offline page is always included. */
  precache?: string[];
  /** URL prefixes of versioned static assets, cached first. Default: Next's `/_next/static/` and `/chat/`. */
  staticPrefixes?: string[];
  /** Icon of a pushed notification (web spec 095). Default `/chat/icons/icon-192.png`. */
  notificationIcon?: string;
};

const js = (v: unknown) => JSON.stringify(v);

/** Header the worker adds to an API answer served from its copy while offline: the page shows the offline notice. */
export const OFFLINE_COPY_HEADER = 'x-doctiling-offline-copy';
/** Message the page posts at sign-out: the worker forgets every API answer it kept. */
export const CLEAR_DATA_MESSAGE = 'CLEAR_DATA';

/**
 * Source of the service worker. Rules (FR-023 as amended 2026-12-05, FR-024):
 * navigations inside the scope are network-first, kept per path, and offline fall
 * back to the kept page, then the chat's start page, then the offline page; reads
 * of the chat API (`GET /api/chat/*`, no stream, no `Authorization`) are
 * network-first and kept so the chat shows what it last saw while offline,
 * flagged with OFFLINE_COPY_HEADER; that copy is dropped on a 401, on
 * CLEAR_DATA (sign-out) and per URL on 403/404. Any other `/api/*`, any non-GET
 * and any request with `Authorization` are never intercepted nor cached.
 * Versioned static assets are cache-first; a new worker waits until the page
 * posts SKIP_WAITING — no skipWaiting on install.
 */
export function serviceWorkerSource({ scope, offlineUrl, version, precache = [], staticPrefixes, notificationIcon = '/chat/icons/icon-192.png' }: ServiceWorkerOptions): string {
  const scoped = ensureSlash(scope);
  const shell = [...new Set([offlineUrl, ...precache])];
  const prefixes = staticPrefixes ?? ['/_next/static/', trimSlashes(scoped.replace(/^\/(en|es)\//, '/')) + '/'];
  return `/* Doctiling Chat service worker ${version} (spec 045 FR-023, FR-024). Generated by @doctiling/chat/pwa. */
const VERSION = ${js(version)};
const SCOPE = ${js(scoped)};
const SHELL_CACHE = 'doctiling-chat-shell-' + VERSION;
const ASSET_CACHE = 'doctiling-chat-assets-' + VERSION;
const DATA_CACHE = 'doctiling-chat-data';
const OFFLINE_COPY_HEADER = ${js(OFFLINE_COPY_HEADER)};
const START_URL = SCOPE.slice(0, -1);
const OFFLINE_URL = ${js(offlineUrl)};
const SHELL = ${js(shell)};
const STATIC_PREFIXES = ${js(prefixes)};
const NOTIFICATION_ICON = ${js(notificationIcon)};

function neverCache(request, url) {
  if (request.method !== 'GET') return true;
  if (request.headers && request.headers.has && request.headers.has('authorization')) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.endsWith('/sw.js')) return true;
  return false;
}

// Reads the chat shows while offline. Never the agent (a stream), the push subscription or anything outside /api/chat/.
function isDataRead(request, url) {
  if (request.method !== 'GET') return false;
  if (request.headers && request.headers.has && request.headers.has('authorization')) return false;
  if (!url.pathname.startsWith('/api/chat/')) return false;
  if (url.pathname.endsWith('/agent') || url.pathname.endsWith('/me/push')) return false;
  return true;
}

function isStaticAsset(url) {
  if (url.pathname === OFFLINE_URL) return false;
  for (const p of STATIC_PREFIXES) if (url.pathname.startsWith(p)) return /\\.(js|css|png|svg|ico|woff2?|webmanifest)$/.test(url.pathname);
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.all(
        SHELL.map((path) =>
          cache.add(new Request(path, { cache: 'reload', credentials: 'same-origin' })).catch(() => {
            /* a missing icon must not break the install */
          }),
        ),
      ),
    ),
  );
  // Deliberately no self.skipWaiting(): the page decides (FR-024).
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('doctiling-chat-') && k !== SHELL_CACHE && k !== ASSET_CACHE && k !== DATA_CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === ${js(CLEAR_DATA_MESSAGE)}) event.waitUntil(caches.delete(DATA_CACHE));
});

const sameOriginOk = (res) => res && res.ok && (res.type === 'basic' || res.type === 'default');
const pageKey = (url) => url.origin + url.pathname;

async function networkFirstNavigation(request) {
  const url = new URL(request.url);
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(request);
    if (sameOriginOk(res)) cache.put(pageKey(url), res.clone()).catch(() => {});
    return res;
  } catch {
    // The chat routes on the client: any kept page of it, or its start page, opens the app offline.
    const kept = (await cache.match(pageKey(url))) || (await cache.match(START_URL));
    if (kept) return kept;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

async function networkFirstData(request) {
  const cache = await caches.open(DATA_CACHE);
  let res;
  try {
    res = await fetch(request);
  } catch (error) {
    const hit = await cache.match(request);
    if (!hit) throw error;
    const headers = new Headers(hit.headers);
    headers.set(OFFLINE_COPY_HEADER, '1');
    return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers });
  }
  // Signed out (or another person): nothing of the previous session stays on the device.
  if (res.status === 401) await caches.delete(DATA_CACHE);
  else if (res.status === 403 || res.status === 404) await cache.delete(request);
  else if (sameOriginOk(res)) await cache.put(request, res.clone()).catch(() => {});
  return res;
}

async function cacheFirstAsset(request) {
  const cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  // Same-origin responses only ('basic' in browsers, 'default' in tests); never an opaque one.
  if (res && res.ok && (res.type === 'basic' || res.type === 'default')) cache.put(request, res.clone()).catch(() => {});
  return res;
}

// Web spec 095: the server pushes studio paths (/kb/<kb>/<doc>, /kb/<kb>?…); from the chat they
// open the chat's own screens. Anything else (e.g. /upgrade) is opened as it is.
function chatUrl(raw) {
  try {
    const u = new URL(raw || SCOPE, self.location.origin);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts[0] === 'kb' && parts[1]) return SCOPE + 'kb/' + parts[1] + (parts[2] ? '/doc/' + parts[2] : '');
    return u.pathname + u.search;
  } catch {
    return SCOPE;
  }
}

self.addEventListener('push', (event) => {
  let payload = null;
  try {
    payload = event.data ? event.data.json() : null;
  } catch {
    payload = null;
  }
  if (!payload || !payload.title) return;
  event.waitUntil(
    (async () => {
      // While the chat is on screen the inbox already shows it live.
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (wins.some((c) => c.visibilityState === 'visible' && c.focused)) return;
      await self.registration.showNotification(payload.title, {
        body: payload.body || '',
        icon: NOTIFICATION_ICON,
        badge: NOTIFICATION_ICON,
        tag: payload.tag || 'doctiling-chat',
        data: { url: chatUrl(payload.url) },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || SCOPE;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const win = wins.find((c) => new URL(c.url).pathname.startsWith(SCOPE)) || wins[0];
      if (win) {
        await win.focus();
        if ('navigate' in win) {
          try {
            await win.navigate(url);
          } catch {
            /* a detached client: focus is enough */
          }
        }
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (isDataRead(request, url)) {
    event.respondWith(networkFirstData(request));
    return;
  }
  if (neverCache(request, url)) return; // falls through to the network, no respondWith
  if (request.mode === 'navigate') {
    // Only the chat's own pages get the offline fallback; the studio is not this worker's business.
    if (url.pathname === SCOPE.slice(0, -1) || url.pathname.startsWith(SCOPE)) event.respondWith(networkFirstNavigation(request));
    return;
  }
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirstAsset(request));
  }
});
`;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The static page the worker serves when a navigation fails offline. Bilingual copy, one language per `locale`. */
export function offlineHtml(locale: Language): string {
  const c = COPY[locale];
  return `<!doctype html>
<html lang="${locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="${CHAT_THEME_COLOR}" />
    <meta name="robots" content="noindex" />
    <title>Doctiling Chat</title>
    <style>
      :root { --bg: #fbfaf9; --fg: #212e3b; --muted: #53606e; --primary: #798a75; --primary-fg: #f6f7f9; }
      @media (prefers-color-scheme: dark) {
        :root { --bg: #181f25; --fg: #e8e2d9; --muted: #b0a99b; --primary: #92a58d; --primary-fg: #181f25; }
      }
      html, body { height: 100%; margin: 0; background: var(--bg); color: var(--fg); font-family: Inter, system-ui, -apple-system, 'Segoe UI', sans-serif; }
      main { min-height: 100%; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 2rem 1.5rem calc(2rem + env(safe-area-inset-bottom)); box-sizing: border-box; }
      h1 { font-family: Fraunces, Georgia, serif; font-weight: 600; font-size: 1.5rem; margin: 1rem 0 0.5rem; }
      p { color: var(--muted); max-width: 28rem; margin: 0.25rem 0; }
      button { margin-top: 1.5rem; min-height: 44px; padding: 0 1.5rem; border: 0; border-radius: 10px; background: var(--primary); color: var(--primary-fg); font: inherit; font-weight: 500; }
      svg { width: 48px; height: 48px; color: var(--muted); }
    </style>
  </head>
  <body>
    <main>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 20h.01" /><path d="M8.5 16.4a5 5 0 0 1 7 0" /><path d="M5 12.9a10 10 0 0 1 5.2-2.7" /><path d="M19 12.9a10 10 0 0 0-2.1-1.6" /><path d="M2 8.8A15 15 0 0 1 8.4 5.4" /><path d="M22 8.8a15 15 0 0 0-6.1-3.3" /><path d="m2 2 20 20" />
      </svg>
      <h1>${escapeHtml(c.offlineTitle)}</h1>
      <p>${escapeHtml(c.offlineLead)}</p>
      <p>${escapeHtml(c.offlineBody)}</p>
      <button type="button" onclick="location.reload()">${escapeHtml(c.retry)}</button>
    </main>
    <script>
      addEventListener('online', function () { location.reload(); });
    </script>
  </body>
</html>
`;
}

/**
 * iOS launch screens (iOS ignores the manifest splash): one portrait PNG per
 * iPhone viewport, generated by `npm run icons` into public/icons as
 * `splash-{w*ratio}x{h*ratio}.png`. `width`/`height` are CSS pixels.
 */
export const APPLE_STARTUP_IMAGES = [
  { width: 440, height: 956, ratio: 3 }, // 16 Pro Max
  { width: 402, height: 874, ratio: 3 }, // 16 Pro
  { width: 430, height: 932, ratio: 3 }, // 14 Pro Max, 15/16 Plus, 15 Pro Max
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 428, height: 926, ratio: 3 }, // 12/13 Pro Max, 14 Plus
  { width: 390, height: 844, ratio: 3 }, // 12, 13, 14, 12/13 Pro
  { width: 375, height: 812, ratio: 3 }, // X, XS, 11 Pro, 12/13 mini
  { width: 414, height: 896, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 414, height: 896, ratio: 2 }, // XR, 11
  { width: 414, height: 736, ratio: 3 }, // 8 Plus
  { width: 375, height: 667, ratio: 2 }, // 8, SE 2/3
] as const;

/** `<link rel="apple-touch-startup-image">` entries for the host's metadata (Next `appleWebApp.startupImage`). */
export function appleStartupImages(iconsBase = '/chat/icons'): Array<{ url: string; media: string }> {
  const icons = trimSlashes(iconsBase);
  return APPLE_STARTUP_IMAGES.map(({ width, height, ratio }) => ({
    url: `${icons}/splash-${width * ratio}x${height * ratio}.png`,
    media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
  }));
}

/** The home-screen icon iOS uses (`<link rel="apple-touch-icon">`). */
export const appleTouchIcon = (iconsBase = '/chat/icons') => `${trimSlashes(iconsBase)}/apple-touch-icon.png`;
