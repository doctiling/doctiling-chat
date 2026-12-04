import * as React from 'react';
import { Check, Facebook, Link2, Linkedin, Mail, MessageCircle, Share2, Twitter } from 'lucide-react';
import { Sheet } from './Sheet';
import { useLanguage } from '../i18n/use-language';

/** Where a published page can be sent — the same places the published wiki offers, plus e-mail. */
const TARGETS = [
  { key: 'whatsapp', Icon: MessageCircle, href: (u: string, t: string) => `https://wa.me/?text=${t}%20${u}` },
  { key: 'x', Icon: Twitter, href: (u: string, t: string) => `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
  { key: 'linkedin', Icon: Linkedin, href: (u: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
  { key: 'facebook', Icon: Facebook, href: (u: string) => `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  { key: 'email', Icon: Mail, href: (u: string, t: string) => `mailto:?subject=${t}&body=${u}` },
] as const;

/** An absolute link from a path the chat knows (`/es/p/x`). */
export function absoluteUrl(href: string): string {
  try {
    return new URL(href, window.location.origin).toString();
  } catch {
    return href;
  }
}

/**
 * Share a published page (owner 2026-12-03: "the chat should have a share option like the wiki"): the device's
 * own share sheet when there is one, then copy link and the usual places. Sending opens the destination app;
 * the chat itself stays where it is.
 */
export function ShareSheet({ open, onOpenChange, url, name }: { open: boolean; onOpenChange: (open: boolean) => void; url: string; name: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = React.useState(false);
  const link = absoluteUrl(url);
  const native = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  React.useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      /* the link stays on screen to copy by hand */
    }
  };

  const item =
    'flex min-h-[52px] w-full items-center gap-3 px-1 py-2 text-left hover:bg-muted active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('share.title')} description={name}>
      <div className="grid gap-3 pb-2" data-testid="share-sheet">
        <code className="break-all rounded bg-muted px-2 py-1.5 text-xs" data-testid="share-url">
          {link}
        </code>
        <ul className="divide-y divide-border">
          {native && (
            <li>
              <button
                type="button"
                className={item}
                data-testid="share-native"
                onClick={() => void navigator.share({ title: name, url: link }).then(() => onOpenChange(false), () => undefined)}
              >
                <Share2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-medium">{t('share.native')}</span>
              </button>
            </li>
          )}
          <li>
            <button type="button" className={item} data-testid="share-copy" onClick={() => void copy()}>
              {copied ? (
                <Check className="h-5 w-5 text-accent" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Link2 className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="font-medium">{copied ? t('share.copied') : t('share.copy')}</span>
            </button>
          </li>
          {TARGETS.map(({ key, Icon, href }) => (
            <li key={key}>
              <a
                className={item}
                href={href(encodeURIComponent(link), encodeURIComponent(name))}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`share-${key}`}
              >
                <Icon className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-medium">{t(`share.to.${key}`)}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
