// Web spec 095: Web Push for the chat's own service worker (scope /{locale}/chat/). The studio has its
// own worker and subscription; the server sends to every subscription of the person.
import type { ChatApi } from './api';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'PushManager' in window && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'Notification' in window;
}

const scopeOf = (basePath: string) => `${basePath.replace(/\/+$/, '')}/`;

/** Whether this device should be offered to turn push on (supported, not blocked, not subscribed yet). */
export async function shouldOfferPush(basePath: string): Promise<boolean> {
  if (!pushSupported() || Notification.permission === 'denied') return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(scopeOf(basePath));
    if (!reg) return false;
    return !(await reg.pushManager.getSubscription());
  } catch {
    return false;
  }
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export type EnablePushResult = 'enabled' | 'denied' | 'unavailable';

/** Asks permission (needs the person's tap), subscribes the chat's worker and tells the server. */
export async function enablePush(api: Pick<ChatApi, 'pushKey' | 'subscribePush'>, basePath: string): Promise<EnablePushResult> {
  if (!pushSupported() || !api.pushKey || !api.subscribePush) return 'unavailable';
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') return 'denied';
  try {
    const key = await api.pushKey();
    const reg = await navigator.serviceWorker.getRegistration(scopeOf(basePath));
    if (!key || !reg) return 'unavailable';
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
    const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return 'unavailable';
    await api.subscribePush({ endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } });
    return 'enabled';
  } catch {
    return 'unavailable';
  }
}

/** Whether this device is subscribed already: the inbox then offers the way back. */
export async function pushIsOn(basePath: string): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(scopeOf(basePath));
    return !!(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Turns push off for this device: the browser forgets the subscription and so does the server. */
export async function disablePush(api: Pick<ChatApi, 'unsubscribePush'>, basePath: string): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration(scopeOf(basePath));
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return false;
    const { endpoint } = sub;
    await sub.unsubscribe();
    // The device is off either way; the server row is cleaned when its next send fails.
    await api.unsubscribePush?.(endpoint).catch(() => false);
    return true;
  } catch {
    return false;
  }
}
