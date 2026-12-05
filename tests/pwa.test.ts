import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lightColors } from '@doctiling/brand';
import { APPLE_STARTUP_IMAGES, CLEAR_DATA_MESSAGE, OFFLINE_COPY_HEADER, appleStartupImages, appleTouchIcon, manifestFor, offlineHtml, serviceWorkerSource } from '../src/pwa';

const root = path.resolve(__dirname, '..');

// T069 — manifest: own identity, icons, colors from the brand tokens, scope/start under /{locale}/chat (FR-021). [TS-396, TS-402]
describe('manifestFor (T069)', () => {
  const m = manifestFor('es', { startUrl: '/es/chat', scope: '/es/chat/', iconsBase: '/chat/icons' });

  it('declares the chat identity: name, short_name, standalone, own scope = id, launch_handler (TS-402)', () => {
    expect(m.name).toBe('Doctiling Chat');
    expect(m.short_name).toBe('Chat');
    expect(m.display).toBe('standalone');
    expect(m.scope).toBe('/es/chat/');
    expect(m.id).toBe('/es/chat/');
    expect(m.start_url).toBe('/es/chat');
    expect(m.lang).toBe('es');
    expect(m.launch_handler).toEqual({ client_mode: 'navigate-existing' });
    expect(manifestFor('en', { startUrl: '/en/chat', scope: '/en/chat' }).scope).toBe('/en/chat/');
  });

  it('offers long-press shortcuts (ask, search, settings) and a GET share target under its scope', () => {
    expect(m.shortcuts.map((x) => [x.name, x.url])).toEqual([
      ['Preguntar', '/es/chat/kb?mode=ask'],
      ['Buscar', '/es/chat/kb?mode=search'],
      ['Ajustes', '/es/chat/settings'],
    ]);
    expect(m.share_target).toEqual({ action: '/es/chat/share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } });
    for (const x of m.shortcuts) expect(x.url.startsWith(m.scope)).toBe(true);
    expect(m.share_target.action.startsWith(m.scope)).toBe(true);
    expect(manifestFor('en', { startUrl: '/en/chat/', scope: '/en/chat/' }).shortcuts[0]).toMatchObject({ name: 'Ask', url: '/en/chat/kb?mode=ask' });
  });

  it('ships an iOS home-screen icon and one launch screen per iPhone viewport, at the exact pixel size', () => {
    expect(appleTouchIcon()).toBe('/chat/icons/apple-touch-icon.png');
    expect(existsSync(path.join(root, 'public', 'icons', 'apple-touch-icon.png'))).toBe(true);
    const images = appleStartupImages('/chat/icons/');
    expect(images).toHaveLength(APPLE_STARTUP_IMAGES.length);
    APPLE_STARTUP_IMAGES.forEach(({ width, height, ratio }, i) => {
      const { url, media } = images[i]!;
      expect(media).toBe(`(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`);
      const file = readFileSync(path.join(root, 'public', 'icons', path.basename(url)));
      // PNG IHDR: width and height at bytes 16..23.
      expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([width * ratio, height * ratio]);
    });
    expect(new Set(images.map((x) => x.media)).size).toBe(images.length);
  });

  it('ships its own icons (any + maskable, 192 and 512) under iconsBase and they exist in public/icons', () => {
    const purposes = (p: string) => m.icons.filter((i) => i.purpose === p).map((i) => i.sizes).sort();
    expect(purposes('any')).toEqual(['192x192', '512x512']);
    expect(purposes('maskable')).toEqual(['192x192', '512x512']);
    for (const icon of m.icons) {
      expect(icon.src.startsWith('/chat/icons/')).toBe(true);
      const file = path.join(root, 'public', 'icons', path.basename(icon.src));
      expect(existsSync(file), icon.src).toBe(true);
      expect([...readFileSync(file).subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    }
  });

  it('colors come from the brand tokens and the offline page agrees on theme-color (TS-396)', () => {
    expect(m.theme_color.toLowerCase()).toBe(lightColors.primary.toLowerCase());
    expect(m.background_color.toLowerCase()).toBe(lightColors.background.toLowerCase());
    expect(offlineHtml('en')).toContain(`<meta name="theme-color" content="${m.theme_color}" />`);
  });
});

// T070 — the generated worker in a fake ServiceWorkerGlobalScope: precache of the offline page,
// navigation inside the scope network-first → offline page, /api/* and Authorization requests NEVER cached,
// static assets cache-first, SKIP_WAITING by message, no skipWaiting on install. [TS-398, TS-401]
const ORIGIN = 'https://studio.tenant.test';
const SW_OPTS = { scope: '/es/chat/', offlineUrl: '/es/chat/offline.html', version: '0.2.0', precache: ['/chat/icons/icon-192.png'] };

type Listener = (event: FakeEvent) => void;
type FakeEvent = { request?: Request; data?: unknown; notification?: unknown; waitUntil: (p: Promise<unknown>) => void; respondWith: (r: Response | Promise<Response>) => void };

class FakeCache {
  store = new Map<string, Response>();
  async add(req: Request | string) {
    const r = typeof req === 'string' ? new Request(new URL(req, ORIGIN).toString()) : req;
    const res = await fetch(r);
    this.store.set(new URL(r.url).pathname, res.clone());
  }
  async match(req: Request | string) {
    const key = typeof req === 'string' ? new URL(req, ORIGIN).pathname : new URL(req.url).pathname;
    const hit = this.store.get(key);
    return hit ? hit.clone() : undefined;
  }
  async put(req: Request | string, res: Response) {
    const key = typeof req === 'string' ? new URL(req, ORIGIN).pathname : new URL(req.url).pathname;
    this.store.set(key, res);
  }
  async delete(req: Request | string) {
    const key = typeof req === 'string' ? new URL(req, ORIGIN).pathname : new URL(req.url).pathname;
    return this.store.delete(key);
  }
}

// In a real worker, `new Request('/x')` resolves against the scope's location; Node's needs an absolute URL.
class ScopedRequest extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === 'string' ? new URL(input, ORIGIN).toString() : input, init);
  }
}

function makeScope(source = serviceWorkerSource(SW_OPTS)) {
  const listeners = new Map<string, Listener[]>();
  const caches = new Map<string, FakeCache>();
  const scope = {
    location: new URL(`${ORIGIN}/es/chat/sw.js`),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => [] as unknown[]), openWindow: vi.fn(async () => null) },
    registration: { showNotification: vi.fn(async () => {}) },
    addEventListener: (type: string, fn: Listener) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    caches: {
      open: async (name: string) => {
        if (!caches.has(name)) caches.set(name, new FakeCache());
        return caches.get(name)!;
      },
      keys: async () => [...caches.keys()],
      delete: async (name: string) => caches.delete(name),
    },
    Request: ScopedRequest,
    Response,
    Headers,
    URL,
    Promise,
    console,
    fetch: (...args: Parameters<typeof fetch>) => (globalThis.fetch as typeof fetch)(...args),
  };
  (scope as unknown as { self: unknown }).self = scope;
  vm.runInNewContext(source, scope, { filename: 'sw.js' });
  const dispatch = async (type: string, init: Partial<FakeEvent> = {}) => {
    const pending: Promise<unknown>[] = [];
    let response: Promise<Response> | null = null;
    const event: FakeEvent = {
      ...init,
      waitUntil: (p) => pending.push(p),
      respondWith: (r) => {
        response = Promise.resolve(r);
      },
    };
    for (const fn of listeners.get(type) ?? []) fn(event);
    await Promise.all(pending);
    return response as Promise<Response> | null;
  };
  return { scope, caches, dispatch };
}

// Node's Request refuses mode 'navigate' (browser-only): set it after construction.
const req = (p: string, { mode, ...init }: RequestInit & { mode?: RequestMode } = {}) => {
  const r = new Request(`${ORIGIN}${p}`, init);
  if (mode) Object.defineProperty(r, 'mode', { value: mode });
  return r;
};

describe('serviceWorkerSource (T070)', () => {
  let network: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    network = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      return new Response(`net:${new URL(url).pathname}`, { status: 200, headers: { 'content-type': 'text/plain' } });
    });
    vi.stubGlobal('fetch', network);
  });

  it('is plain JavaScript that embeds the version, the scope and the offline URL, and never mentions a vendor', () => {
    const src = serviceWorkerSource(SW_OPTS);
    expect(src).toContain(`const VERSION = "0.2.0";`);
    expect(src).toContain(`const SCOPE = "/es/chat/";`);
    expect(src).toContain(`const OFFLINE_URL = "/es/chat/offline.html";`);
    expect(() => new vm.Script(src)).not.toThrow();
    expect(src).not.toMatch(/\bskipWaiting\(\)\s*;?\s*\/\/\s*install/);
  });

  it('install precaches the offline page and icons and does NOT call skipWaiting (TS-401)', async () => {
    const { scope, caches, dispatch } = makeScope();
    await dispatch('install');
    const shell = [...caches.values()][0]!;
    expect([...shell.store.keys()]).toEqual(expect.arrayContaining(['/es/chat/offline.html', '/chat/icons/icon-192.png']));
    expect(scope.skipWaiting).not.toHaveBeenCalled();
  });

  it('SKIP_WAITING message → skipWaiting; other messages ignored (TS-401)', async () => {
    const { scope, dispatch } = makeScope();
    await dispatch('message', { data: { type: 'OTHER' } });
    expect(scope.skipWaiting).not.toHaveBeenCalled();
    await dispatch('message', { data: { type: 'SKIP_WAITING' } });
    expect(scope.skipWaiting).toHaveBeenCalledTimes(1);
  });

  it('a navigation inside the scope is network-first; offline it opens the kept page, then the start page, then the offline page (FR-023 amended 2026-12-05)', async () => {
    const { dispatch } = makeScope(serviceWorkerSource({ ...SW_OPTS, precache: ['/es/chat'] }));
    await dispatch('install');
    const online = await dispatch('fetch', { request: req('/es/chat/kb/abc', { mode: 'navigate' }) });
    expect(await online!.text()).toBe('net:/es/chat/kb/abc');
    network.mockImplementation(async () => Promise.reject(new TypeError('offline')));
    const kept = await dispatch('fetch', { request: req('/es/chat/kb/abc', { mode: 'navigate' }) });
    expect(await kept!.text()).toBe('net:/es/chat/kb/abc');
    const start = await dispatch('fetch', { request: req('/es/chat/settings', { mode: 'navigate' }) });
    expect(await start!.text()).toBe('net:/es/chat');
  });

  it('offline with nothing kept, a navigation gets the offline page', async () => {
    const { dispatch } = makeScope();
    await dispatch('install');
    network.mockImplementation(async () => Promise.reject(new TypeError('offline')));
    const offline = await dispatch('fetch', { request: req('/es/chat/kb/abc', { mode: 'navigate' }) });
    expect(await offline!.text()).toBe('net:/es/chat/offline.html');
  });

  it('a navigation to the studio (outside the scope) is left to the browser', async () => {
    const { dispatch } = makeScope();
    expect(await dispatch('fetch', { request: req('/es/kb', { mode: 'navigate' }) })).toBeNull();
    expect(await dispatch('fetch', { request: req('/es/chatty', { mode: 'navigate' }) })).toBeNull();
  });

  it('never intercepts other /api/*, the agent stream, non-GET or a request with Authorization, so nothing of them is ever cached', async () => {
    const { caches, dispatch } = makeScope();
    await dispatch('install');
    const before = [...caches.values()].flatMap((c) => [...c.store.keys()]);
    for (const r of [
      req('/api/auth/session'),
      req('/api/realtime?kb=kb'),
      req('/api/me/timezone'),
      req('/api/chat/me', { headers: { Authorization: 'Bearer x' } }),
      req('/api/chat/knowledge-bases/kb/session/clear', { method: 'POST' }),
      req('/api/chat/knowledge-bases/kb/documents/d', { method: 'DELETE' }),
      req('/_next/static/chunks/app.js', { headers: { Authorization: 'Bearer x' } }),
      req('/api/chat/knowledge-bases/kb/agent', { method: 'POST', body: '{}' }),
      req('/es/chat/sw.js'),
    ]) {
      const res = await dispatch('fetch', { request: r });
      expect(res, r.url).toBeNull(); // no respondWith → browser goes to the network untouched
    }
    const after = [...caches.values()].flatMap((c) => [...c.store.keys()]);
    expect(after).toEqual(before);
    expect(after.some((k) => k.startsWith('/api/'))).toBe(false);
  });

  it('reads of the chat API are network-first and kept; offline they come from the copy, flagged (FR-023 amended 2026-12-05)', async () => {
    const { caches, dispatch } = makeScope();
    const online = await dispatch('fetch', { request: req('/api/chat/knowledge-bases') });
    expect(await online!.text()).toBe('net:/api/chat/knowledge-bases');
    expect(online!.headers.get(OFFLINE_COPY_HEADER)).toBeNull();
    expect(caches.get('doctiling-chat-data')!.store.has('/api/chat/knowledge-bases')).toBe(true);
    network.mockImplementation(async () => Promise.reject(new TypeError('offline')));
    const offline = await dispatch('fetch', { request: req('/api/chat/knowledge-bases') });
    expect(await offline!.text()).toBe('net:/api/chat/knowledge-bases');
    expect(offline!.headers.get(OFFLINE_COPY_HEADER)).toBe('1');
    await expect(dispatch('fetch', { request: req('/api/chat/knowledge-bases/kb/session') })).rejects.toThrow('offline');
  });

  it('forgets the copy on a 401 and at sign-out, and a URL on 403/404; the copy survives a new version', async () => {
    const { scope, caches, dispatch } = makeScope();
    await dispatch('fetch', { request: req('/api/chat/knowledge-bases') });
    await dispatch('fetch', { request: req('/api/chat/knowledge-bases/kb/documents/d') });
    network.mockImplementationOnce(async () => new Response('{}', { status: 404 }));
    await dispatch('fetch', { request: req('/api/chat/knowledge-bases/kb/documents/d') });
    expect([...caches.get('doctiling-chat-data')!.store.keys()]).toEqual(['/api/chat/knowledge-bases']);
    await dispatch('activate');
    expect(caches.has('doctiling-chat-data')).toBe(true);
    network.mockImplementationOnce(async () => new Response('{}', { status: 401 }));
    await dispatch('fetch', { request: req('/api/chat/me') });
    expect(caches.has('doctiling-chat-data')).toBe(false);
    await dispatch('fetch', { request: req('/api/chat/me') });
    await dispatch('message', { data: { type: CLEAR_DATA_MESSAGE } });
    expect(caches.has('doctiling-chat-data')).toBe(false);
    expect(scope.skipWaiting).not.toHaveBeenCalled();
  });

  it('cross-origin requests are left alone', async () => {
    const { dispatch } = makeScope();
    expect(await dispatch('fetch', { request: new Request('https://cdn.example.test/x.js') })).toBeNull();
  });

  it('static assets (/_next/static, /chat/icons) are cache-first and versioned by the cache name', async () => {
    const { caches, dispatch } = makeScope();
    const first = await dispatch('fetch', { request: req('/_next/static/chunks/app-abc123.js') });
    expect(await first!.text()).toBe('net:/_next/static/chunks/app-abc123.js');
    expect(network).toHaveBeenCalledTimes(1);
    const second = await dispatch('fetch', { request: req('/_next/static/chunks/app-abc123.js') });
    expect(await second!.text()).toBe('net:/_next/static/chunks/app-abc123.js');
    expect(network).toHaveBeenCalledTimes(1);
    await dispatch('fetch', { request: req('/chat/icons/icon-512.png') });
    expect([...caches.keys()].every((k) => k.startsWith('doctiling-chat-') && k.includes('0.2.0'))).toBe(true);
    // A chat page (HTML) is never a static asset even under a static prefix.
    expect(await dispatch('fetch', { request: req('/chat/anything') })).toBeNull();
  });

  it('activate drops caches of other versions and claims clients', async () => {
    const { scope, caches, dispatch } = makeScope();
    await scope.caches.open('doctiling-chat-shell-0.1.0');
    await scope.caches.open('unrelated');
    await dispatch('install');
    await dispatch('activate');
    expect(caches.has('doctiling-chat-shell-0.1.0')).toBe(false);
    expect(caches.has('unrelated')).toBe(true);
    expect(scope.clients.claim).toHaveBeenCalled();
  });
});

describe('serviceWorkerSource — push (web spec 095)', () => {
  const pushEvent = (payload: unknown) => ({ data: { json: () => payload } });

  it('shows a pushed alert with the chat icon and keeps the chat path to open', async () => {
    const { scope, dispatch } = makeScope();
    await dispatch('push', pushEvent({ title: 'Vence hoy', body: 'Revisa', url: '/kb/kb1/d1', tag: 'agent-alert-1' }) as never);
    expect(scope.registration.showNotification).toHaveBeenCalledWith('Vence hoy', {
      body: 'Revisa',
      icon: '/chat/icons/icon-192.png',
      badge: '/chat/icons/icon-192.png',
      tag: 'agent-alert-1',
      data: { url: '/es/chat/kb/kb1/doc/d1' },
    });
  });

  it('maps a base link to its conversation and leaves other paths as they are', async () => {
    const { scope, dispatch } = makeScope();
    await dispatch('push', pushEvent({ title: 't', url: '/kb/kb1?panel=automations' }) as never);
    await dispatch('push', pushEvent({ title: 't', url: '/upgrade' }) as never);
    const urls = scope.registration.showNotification.mock.calls.map((c) => (c as unknown as [string, { data: { url: string } }])[1].data.url);
    expect(urls).toEqual(['/es/chat/kb/kb1', '/upgrade']);
  });

  it('stays quiet while a chat window is visible and focused, and ignores an empty push', async () => {
    const { scope, dispatch } = makeScope();
    scope.clients.matchAll.mockResolvedValue([{ visibilityState: 'visible', focused: true, url: `${ORIGIN}/es/chat/kb` }]);
    await dispatch('push', pushEvent({ title: 't' }) as never);
    await dispatch('push', { data: { json: () => ({}) } } as never);
    expect(scope.registration.showNotification).not.toHaveBeenCalled();
  });

  it('a click focuses an open chat window and navigates it, or opens one', async () => {
    const { scope, dispatch } = makeScope();
    const close = vi.fn();
    const win = { url: `${ORIGIN}/es/chat/kb`, focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
    scope.clients.matchAll.mockResolvedValue([win]);
    await dispatch('notificationclick', { notification: { close, data: { url: '/es/chat/kb/kb1/doc/d1' } } } as never);
    expect(close).toHaveBeenCalled();
    expect(win.focus).toHaveBeenCalled();
    expect(win.navigate).toHaveBeenCalledWith('/es/chat/kb/kb1/doc/d1');
    scope.clients.matchAll.mockResolvedValue([]);
    await dispatch('notificationclick', { notification: { close, data: { url: '/es/chat/kb/kb1' } } } as never);
    expect(scope.clients.openWindow).toHaveBeenCalledWith('/es/chat/kb/kb1');
  });
});

describe('offlineHtml', () => {
  it.each([
    ['en', 'No connection', 'Retry'],
    ['es', 'Sin conexión', 'Reintentar'],
  ] as const)('renders the %s page with its lang, copy and a reload button', (locale, title, retry) => {
    const html = offlineHtml(locale);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain(`<h1>${title}</h1>`);
    expect(html).toContain(`>${retry}</button>`);
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain("addEventListener('online'");
  });
});
