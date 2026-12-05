// Connectivity signal (FR-023): navigator.onLine plus fetch failures reported
// by the screens, so the banner appears within seconds even when the OS still
// believes it is online.
import * as React from 'react';

type Listener = (online: boolean) => void;
const listeners = new Set<Listener>();
let forcedOffline = false;
/** The last API answer came from the worker's offline copy: a screen's success does not mean online. */
let lastWasCopy = false;

function current(): boolean {
  if (forcedOffline) return false;
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function emit() {
  const v = current();
  for (const l of listeners) l(v);
}

/** A screen saw a network failure: show offline until a request succeeds or the OS says online. */
export function reportNetworkFailure() {
  forcedOffline = true;
  emit();
}

export function reportNetworkSuccess() {
  if (!forcedOffline || lastWasCopy) return;
  forcedOffline = false;
  emit();
}

/** Called by the API client on every answer: `copy` = served from the offline copy (FR-023 amended 2026-12-05). */
export function reportApiAnswer(copy: boolean) {
  lastWasCopy = copy;
  if (copy && !forcedOffline) {
    forcedOffline = true;
    emit();
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    forcedOffline = false;
    emit();
  });
  window.addEventListener('offline', emit);
}

export function useOnline(): boolean {
  const [online, setOnline] = React.useState(current);
  React.useEffect(() => {
    listeners.add(setOnline);
    setOnline(current());
    return () => {
      listeners.delete(setOnline);
    };
  }, []);
  return online;
}
