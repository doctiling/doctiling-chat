import * as React from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { IconButton } from '../components/IconButton';
import { ShareSheet } from '../components/ShareSheet';
import { useLanguage } from '../i18n/use-language';
import { useChat } from '../lib/chat-context';
import { navigate, type PublishedKind } from '../lib/router';

/** Where a base's published page lives in the studio (`/es/p/{wikiId}`, `/es/c/{slug}`). */
export function publishedHref(locale: string, kind: PublishedKind, id: string): string {
  return kind === 'wiki' ? `/${locale}/p/${encodeURIComponent(id)}` : `/${locale}/c/${encodeURIComponent(id)}`;
}

/**
 * A base's wiki or public chat inside the chat (owner 2026-12-03): opening another window broke the installed
 * app — there was no way back. The page is shown in place and stays navigable (its own links move inside it);
 * the header goes back to the conversation and shares the page.
 */
export function Published({ kbId, kind }: { kbId: string; kind: PublishedKind }) {
  const { t } = useLanguage();
  const { api, paths, locale } = useChat();
  const [target, setTarget] = React.useState<{ href: string; name: string } | null | undefined>(undefined);
  const [sharing, setSharing] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    api
      .knowledgeBases()
      .then(({ items }) => {
        if (cancelled) return;
        const kb = items.find((k) => k.id === kbId);
        const id = kind === 'wiki' ? kb?.wikiId : kb?.publicChatSlug;
        setTarget(kb && id ? { href: publishedHref(locale, kind, id), name: kb.name } : null);
      })
      .catch(() => !cancelled && setTarget(null));
    return () => {
      cancelled = true;
    };
  }, [api, kbId, kind, locale]);

  const heading = kind === 'wiki' ? t('published.wiki') : t('published.chat');
  const title = target ? `${target.name} · ${heading}` : heading;

  return (
    <main className="app-shell" data-testid="published">
      <header className="flex items-center gap-1 border-b border-border px-2 py-1.5 md:px-4">
        <IconButton label={t('published.back')} onClick={() => navigate(paths.conversation(kbId))} data-testid="published-back">
          <ArrowLeft strokeWidth={1.75} />
        </IconButton>
        <h1 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{title}</h1>
        {target && (
          <IconButton label={t('share.open')} onClick={() => setSharing(true)} data-testid="published-share">
            <Share2 strokeWidth={1.75} />
          </IconButton>
        )}
      </header>
      {target === undefined && (
        <p role="status" className="px-4 py-8 text-center text-muted-foreground">
          {t('app.loading')}
        </p>
      )}
      {target === null && (
        <p role="alert" className="px-4 py-8 text-center text-muted-foreground" data-testid="published-missing">
          {t('published.missing')}
        </p>
      )}
      {target && (
        <>
          <iframe
            src={target.href}
            aria-label={title}
            className="min-h-0 w-full flex-1 border-0 bg-background"
            data-testid="published-frame"
          />
          <ShareSheet open={sharing} onOpenChange={setSharing} url={target.href} name={title} />
        </>
      )}
    </main>
  );
}
