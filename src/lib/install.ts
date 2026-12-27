// Install-related helpers shared by InstallButton, IosInstallHint and the
// callback screen.
import * as React from 'react';

export function isStandalone(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(display-mode: standalone)')?.matches) return true;
    return (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/**
 * The Doctiling mobile app, which shows this chat in a web view. The web view appends the app's name to its own
 * user agent ("Mozilla/5.0 (…) DoctilingApp/0.6.1"): it is never at the start.
 */
export function isDoctilingApp(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /(^|\s)DoctilingApp\//.test(ua);
}

const subscribeNever = () => () => {};

/** True inside the mobile app, where the chat draws itself like the app's own screens. False while hydrating. */
export function useNativeLook(): boolean {
  return React.useSyncExternalStore(
    subscribeNever,
    () => isDoctilingApp(),
    () => false,
  );
}

export function isIos(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  // iPadOS reports a Mac; a real Mac has no touch points (desktop Chrome on macOS: 0, an iPad: 5).
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
}

/**
 * A phone or a tablet: iOS, Android or any browser that says it is mobile. A desktop browser is not, even a
 * narrow window: the chat there lives inside the studio and installing is an offer, never a gate.
 */
export function isMobileDevice(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  if (isIos(ua) || /android|mobile/i.test(ua)) return true;
  try {
    return (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile === true;
  } catch {
    return false;
  }
}

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(e: BeforeInstallPromptEvent | null) => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    for (const l of promptListeners) l(deferredPrompt);
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    for (const l of promptListeners) l(null);
  });
}

export function useInstallPrompt(): BeforeInstallPromptEvent | null {
  const [p, setP] = React.useState(deferredPrompt);
  React.useEffect(() => {
    promptListeners.add(setP);
    setP(deferredPrompt);
    return () => {
      promptListeners.delete(setP);
    };
  }, []);
  return p;
}

/** Tests only. */
export function _setDeferredPromptForTests(e: BeforeInstallPromptEvent | null) {
  deferredPrompt = e;
  for (const l of promptListeners) l(e);
}
