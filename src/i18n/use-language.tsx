import * as React from 'react';
import { translate, type Language } from './index';

// The language is the person's stored choice (the studio's NEXT_LOCALE cookie), else the host's locale (URL
// segment); the package never detects it from the browser. Owner 2026-12-06: switching changes the choice in
// place, never the URL — an installed app is scoped to the locale it was installed under, and on iOS it has a
// cookie jar of its own, so a navigation to the other locale left the app and the choice was lost on reopen.
type Ctx = {
  language: Language;
  t: (key: string, values?: Record<string, string | number>) => string;
  /** Changes the language now and remembers it (same cookie as the studio). */
  setLanguage?: (next: Language) => void;
};

export const LOCALE_COOKIE = 'NEXT_LOCALE';

export function readLocaleCookie(): Language | null {
  if (typeof document === 'undefined') return null;
  const m = /(?:^|;\s*)NEXT_LOCALE=(en|es)(?:;|$)/.exec(document.cookie);
  return m ? (m[1] as Language) : null;
}

export function writeLocaleCookie(next: Language) {
  if (typeof document === 'undefined') return;
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}

const LanguageContext = React.createContext<Ctx | null>(null);

export function LanguageProvider({
  children,
  language,
  setLanguage,
}: {
  children: React.ReactNode;
  language: Language;
  setLanguage?: (next: Language) => void;
}) {
  const value = React.useMemo<Ctx>(() => ({ language, setLanguage, t: (key, values) => translate(language, key, values) }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): Ctx {
  const ctx = React.useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage outside <LanguageProvider>');
  return ctx;
}

/** For components that may render outside the provider (Markdown in tests, hosts): null there. */
export function useOptionalLanguage(): Ctx | null {
  return React.useContext(LanguageContext);
}
