'use client';

import * as React from 'react';
import { PanelLeftOpen } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { IconButton } from './components/IconButton';
import { useLanguage as useShellLanguage } from './i18n/use-language';
import { InstallGate } from './components/InstallGate';
import { ToastProvider } from './components/Toast';
import { UpdateToast } from './components/UpdateToast';
import type { Language } from './i18n';
import { LanguageProvider, readLocaleCookie, writeLocaleCookie } from './i18n/use-language';
import { ImageRouteProvider, publicImageRoute } from './lib/answer-image';
import { createChatApi } from './lib/api';
import { createPublicChatApi } from './lib/public-api';
import { createPublicHistory } from './lib/public-history';
import { PublicShell } from './screens/PublicShell';
import { ChatProvider, type ChatContextValue } from './lib/chat-context';
import { useNativeLook } from './lib/install';
import { useIsDesktop } from './lib/media';
import { RenderCodeProvider, type RenderCode } from './lib/render-code';
import { RenderEditorProvider, type RenderEditor } from './lib/render-editor';
import { SpeechProvider } from './lib/speech';
import { getPrefs, setPrefs } from './lib/storage';
import { makePaths, navigate, useRoute, type Route } from './lib/router';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { Conversation } from './screens/Conversation';
import { Documents } from './screens/Documents';
import { KnowledgeBases } from './screens/KnowledgeBases';
import { Published } from './screens/Published';
import { NotEnabled } from './screens/NotEnabled';
import { Offline } from './screens/Offline';
import { Settings } from './screens/Settings';
import { Welcome } from './screens/Welcome';

/**
 * The whole contract between the chat and its host (the studio, doctiling-web).
 * The host mounts <ChatApp> on every path under `basePath` and passes the
 * product routes the chat links to; the chat never imports product code.
 */
export type ChatAppProps = {
  /** Where the host mounts the chat, e.g. `/es/chat`. Own history router below it. */
  basePath: string;
  /** The host's locale (URL segment): the language until the person chose one (NEXT_LOCALE cookie). */
  locale: Language;
  /** Prefix for `/api/chat/*` calls; '' (default) = same origin, same session cookie. */
  apiBase?: string;
  /** Studio sign-in page; a 401 sends the person there with `?callbackUrl=<current path>`. */
  signInHref: string;
  /** The studio itself (back link, "chat not enabled" screen). */
  studioHref: string;
  /** Studio sign-out; "Sign out" in Settings is a plain link to it (one session). */
  signOutHref: string;
  /** Shown in Settings. */
  version?: string;
  /** Draws a fenced block that declares a language (e.g. a diagram); null keeps it as code. */
  renderCode?: RenderCode;
  /** Edits one block of a text document with the host's editor (formatted text); absent = a plain text field. */
  renderEditor?: RenderEditor;
  /**
   * Spec 074 (doctiling-web): a knowledge base's public chat — one base, no
   * session, the visitor's history kept in their browser. `getHumanToken`
   * returns a fresh human-check token per question (the host owns the captcha).
   */
  publicChat?: { slug: string; getHumanToken?: () => Promise<string | undefined> };
  /**
   * Web spec 045 FR-025 amendment 2026-12-05: outside the installed mode, ask to install before anything
   * else (phone and desktop). Never in the public chat.
   */
  requireInstall?: boolean;
};

// FR-022: the shell follows the visual viewport so the composer stays above
// the keyboard on iOS, where 100dvh does not shrink with it.
function useVisualViewportHeight() {
  React.useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      document.documentElement.style.setProperty('--app-height', `${Math.round(vv.height)}px`);
      // iOS scrolls the layout viewport under the keyboard: the fixed shell moves with what is visible.
      document.documentElement.style.setProperty('--app-top', `${Math.round(vv.offsetTop)}px`);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
    };
  }, []);
}

// Desktop (≥ md, decided by viewport size, never by user agent): the base list
// stays in a 320 px left column and the route decides the right column —
// conversation, settings or the "pick a base" empty state. Routes and basePath
// are the same as on a phone; only the shell differs.
function DesktopShell({ route }: { route: Route }) {
  const kbId = route.name === 'conversation' || route.name === 'documents' || route.name === 'published' ? route.kbId : undefined;
  const { t } = useShellLanguage();
  // Owner 2026-12-05: the base list can be hidden (button at its right) and comes back from a thin rail, on
  // every screen of the right column; the choice is remembered on this device.
  const [collapsed, setCollapsed] = React.useState(() => getPrefs().sidebarCollapsed === true);
  const toggle = (next: boolean) => {
    setCollapsed(next);
    setPrefs({ sidebarCollapsed: next });
  };
  return (
    <div className="desktop-shell" data-testid="desktop-shell">
      {collapsed ? (
        <div className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border py-2" data-testid="sidebar-rail">
          <BrandMark className="h-8 w-8" />
          <IconButton label={t('sidebar.show')} onClick={() => toggle(false)} data-testid="sidebar-show">
            <PanelLeftOpen strokeWidth={1.75} />
          </IconButton>
        </div>
      ) : (
        <div className="flex w-80 shrink-0 flex-col border-r border-border">
          <KnowledgeBases variant="sidebar" selectedId={kbId} onCollapse={() => toggle(true)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {route.name === 'conversation' && <Conversation key={route.kbId} kbId={route.kbId} docId={route.docId} />}
        {route.name === 'documents' && <Conversation key={route.kbId} kbId={route.kbId} docsOpen />}
        {route.name === 'published' && <Published key={`${route.kbId}-${route.kind}`} kbId={route.kbId} kind={route.kind} />}
        {route.name === 'settings' && <Settings />}
        {route.name === 'kbs' && <Welcome />}
      </div>
    </div>
  );
}

function Router({ basePath }: { basePath: string }) {
  const route = useRoute(basePath);
  const paths = React.useMemo(() => makePaths(basePath), [basePath]);
  const desktop = useIsDesktop();
  useVisualViewportHeight();
  if (desktop && route.name !== 'offline') return <DesktopShell route={route} />;
  switch (route.name) {
    case 'conversation':
      return <Conversation key={route.kbId} kbId={route.kbId} docId={route.docId} />;
    case 'documents':
      return <Documents kbId={route.kbId} />;
    case 'published':
      return <Published key={`${route.kbId}-${route.kind}`} kbId={route.kbId} kind={route.kind} />;
    case 'settings':
      return <Settings />;
    case 'offline':
      return <Offline onRetry={() => navigate(paths.kbs(), { replace: true })} />;
    case 'kbs':
    default:
      return <KnowledgeBases />;
  }
}

export function ChatApp({ basePath, locale, apiBase = '', signInHref, studioHref, signOutHref, version = 'dev', renderCode, renderEditor, publicChat, requireInstall = false }: ChatAppProps) {
  const base = basePath.replace(/\/+$/, '') || '/';
  const [disabled, setDisabled] = React.useState(false);
  // A visitor of a public chat keeps the link's language; a member's choice is the studio's cookie.
  const [language, setLanguageState] = React.useState<Language>(() => (publicChat ? locale : (readLocaleCookie() ?? locale)));
  const applyLanguage = React.useCallback((next: Language) => {
    writeLocaleCookie(next);
    setLanguageState(next);
    if (typeof document !== 'undefined') document.documentElement.lang = next;
  }, []);
  const publicSlug = publicChat?.slug;
  const getHumanToken = publicChat?.getHumanToken;
  const api = React.useMemo(
    () =>
      publicSlug
        ? createPublicChatApi({ apiBase, slug: publicSlug, locale: language, history: createPublicHistory(), getHumanToken })
        : createChatApi({ apiBase, signInHref, onDisabled: () => setDisabled(true) }),
    [apiBase, signInHref, publicSlug, language, getHumanToken],
  );
  // Owner report 2026-12-06: the choice lives on the account too, so an installed phone app (which keeps its own
  // cookies) shows the language chosen in the studio or on another device. Read once per mount; a choice made on
  // this device meanwhile wins over a late answer, and a choice the account could not store (offline) is kept on the
  // device and stored on the next start.
  const apiRef = React.useRef(api);
  apiRef.current = api;
  const chosenHere = React.useRef(false);
  React.useEffect(() => {
    if (publicSlug) return;
    let cancelled = false;
    const pending = getPrefs().pendingLocale;
    if (pending === 'es' || pending === 'en') {
      chosenHere.current = true;
      applyLanguage(pending);
      void apiRef.current.saveLocale?.(pending).then(
        () => setPrefs({ pendingLocale: undefined }),
        () => {},
      );
      return;
    }
    apiRef.current
      .me()
      .then((me) => {
        if (cancelled || chosenHere.current) return;
        if (me.locale === 'es' || me.locale === 'en') applyLanguage(me.locale);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [publicSlug, applyLanguage]);
  const setLanguage = React.useCallback(
    (next: Language) => {
      chosenHere.current = true;
      applyLanguage(next);
      const save = apiRef.current.saveLocale;
      if (!save) return;
      setPrefs({ pendingLocale: next });
      save(next).then(
        () => {
          if (getPrefs().pendingLocale === next) setPrefs({ pendingLocale: undefined });
        },
        () => {}, // stays pending: stored on the next start
      );
    },
    [applyLanguage],
  );
  // Being in the chat is the choice that makes a phone open the chat next time (spec 057); a tenant
  // whose chat is off has no chat to open, so its entry is the studio.
  React.useEffect(() => {
    if (publicSlug) return; // a visitor has no studio; their choice of entry is not ours to record
    setPrefs({ entry: disabled ? 'studio' : 'chat' });
  }, [disabled, publicSlug]);
  // spec 068 FR-028..030: the stored theme goes on <html> before the first paint (no flash of the
  // wrong theme) and, while it is "system", follows the device without a reload.
  React.useLayoutEffect(() => {
    applyTheme();
    return watchSystemTheme();
  }, []);
  // Inside the mobile app the chat wears the app's own screens: `data-native` turns on that part of styles.css, the
  // sheets (drawn in <body>) included.
  const native = useNativeLook();
  React.useLayoutEffect(() => {
    if (!native) return;
    document.documentElement.setAttribute('data-native', '');
    return () => document.documentElement.removeAttribute('data-native');
  }, [native]);
  const value = React.useMemo<ChatContextValue>(
    () => ({ basePath: base, locale: language, signInHref, studioHref, signOutHref, version, api, paths: makePaths(base), publicMode: !!publicSlug }),
    [base, language, signInHref, studioHref, signOutHref, version, api, publicSlug],
  );
  return (
    <ChatProvider value={value}>
      <LanguageProvider language={language} setLanguage={publicSlug ? undefined : setLanguage}>
        <RenderCodeProvider value={renderCode}>
        <RenderEditorProvider value={renderEditor}>
          <SpeechProvider language={language}>
            <ToastProvider>
              {publicSlug ? (
                <ImageRouteProvider value={publicImageRoute(publicSlug, apiBase)}>
                  <PublicShell basePath={base} slug={publicSlug} />
                </ImageRouteProvider>
              ) : disabled ? (
                <NotEnabled />
              ) : (
                <>
                  {requireInstall ? (
                    <InstallGate>
                      <Router basePath={base} />
                    </InstallGate>
                  ) : (
                    <Router basePath={base} />
                  )}
                  <UpdateToast />
                </>
              )}
            </ToastProvider>
          </SpeechProvider>
        </RenderEditorProvider>
        </RenderCodeProvider>
      </LanguageProvider>
    </ChatProvider>
  );
}
