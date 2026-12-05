import * as React from 'react';
import { Download, Loader2, MonitorSmartphone, PlusSquare, Share } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { BrandMark } from './BrandMark';
import { useLanguage } from '../i18n/use-language';
import { isIos, isMobileDevice, isStandalone, useInstallPrompt } from '../lib/install';

/** How long the browser gets to offer installing before the screen admits it cannot. */
export const PROMPT_WAIT_MS = 3000;
const CONTINUE_KEY = 'doctiling-chat:continue-in-browser';

function continuedThisSession(): boolean {
  try {
    return window.sessionStorage.getItem(CONTINUE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Web spec 045 FR-025 amendment 2026-12-05: outside the installed mode, on a phone or a tablet, the chat asks to
 * be installed before anything else. The way on in the browser shows only when the browser cannot install (no
 * install offer, not iOS) or after installing, for this browser session. On a desktop it never blocks (owner
 * 2026-12-05: there the chat is opened from the studio); the base list keeps its "Install" button as an offer.
 */
export function InstallGate({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const prompt = useInstallPrompt();
  const [standalone] = React.useState(isStandalone);
  const [ios] = React.useState(() => isIos());
  const [mobile] = React.useState(() => isMobileDevice());
  const [passed, setPassed] = React.useState(continuedThisSession);
  const [waited, setWaited] = React.useState(false);
  const [installing, setInstalling] = React.useState(false);
  const [installed, setInstalled] = React.useState(false);
  const busy = React.useRef(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), PROMPT_WAIT_MS);
    const onInstalled = () => setInstalled(true);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (standalone || passed || !mobile) return <>{children}</>;

  const install = async () => {
    if (!prompt || busy.current) return;
    busy.current = true;
    setInstalling(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } finally {
      busy.current = false;
      setInstalling(false);
    }
  };

  const continueHere = () => {
    try {
      window.sessionStorage.setItem(CONTINUE_KEY, '1');
    } catch {
      /* blocked storage: it asks again next time */
    }
    setPassed(true);
  };

  const cannotInstall = !prompt && !ios && waited;

  return (
    <main className="fullscreen-panel items-center justify-center overflow-y-auto px-6 text-center" data-testid="install-gate">
      <div className="flex w-full max-w-sm flex-col items-center py-10">
        <BrandMark className="h-16 w-16" />
        <h1 className="mt-6 font-display text-2xl font-semibold">{installed ? t('install.doneTitle') : t('install.title')}</h1>
        <p className="mt-2 text-muted-foreground">{installed ? t('install.doneBody') : t('install.body')}</p>
        {!installed && (
          <ul className="mt-6 grid w-full gap-2 text-left text-sm">
            {(['offline', 'notifications', 'fullscreen'] as const).map((k) => (
              <li key={k} className="rounded-lg border border-border bg-card px-3 py-2 text-card-foreground">
                {t(`install.benefits.${k}`)}
              </li>
            ))}
          </ul>
        )}
        {!installed && prompt && (
          <Button size="lg" className="mt-6 w-full" onClick={() => void install()} disabled={installing} aria-busy={installing || undefined} data-testid="install-gate-install">
            {installing ? <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Download strokeWidth={1.75} aria-hidden="true" />}
            {t('pwa.install')}
          </Button>
        )}
        {!installed && ios && (
          <ol className="mt-6 grid w-full gap-3 text-left text-sm" data-testid="install-gate-ios">
            <li className="flex items-center gap-3">
              <Share className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              {t('install.ios.share')}
            </li>
            <li className="flex items-center gap-3">
              <PlusSquare className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              {t('install.ios.add')}
            </li>
            <li className="flex items-center gap-3">
              <MonitorSmartphone className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              {t('install.ios.open')}
            </li>
          </ol>
        )}
        {!installed && !prompt && !ios && !waited && (
          <div role="status" aria-label={t('app.loading')} className="mt-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {cannotInstall && !installed && <p className="mt-6 text-sm text-muted-foreground" data-testid="install-gate-unsupported">{t('install.unsupported')}</p>}
        {(cannotInstall || installed) && (
          <Button variant="outline" size="lg" className="mt-4 w-full" onClick={continueHere} data-testid="install-gate-continue">
            {t('install.continue')}
          </Button>
        )}
      </div>
    </main>
  );
}
