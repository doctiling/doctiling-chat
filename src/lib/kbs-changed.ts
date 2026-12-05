// The base list (phone screen or desktop sidebar) reloads when a base is created or deleted elsewhere in the chat.
const EVENT = 'doctiling-chat:kbs-changed';

export function announceKbsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function onKbsChanged(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
