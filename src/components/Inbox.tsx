import * as React from 'react';
import { Bell, BellOff, BellRing, CheckCheck, Trash2, X } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { IconButton } from './IconButton';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import type { NotificationLinkView, NotificationView } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { isDoctilingApp } from '../lib/install';
import { disablePush, enablePush, pushIsOn, shouldOfferPush } from '../lib/push';
import { usePersonalRealtime } from '../lib/realtime';
import { navigate } from '../lib/router';

// Web spec 095: the person's inbox inside the chat — agent alerts and reminders, finished jobs,
// limits — the same rows the studio shows. Each item leads to what to do; the panel also offers to
// turn on push for this device. The public chat has no inbox (its API has no `notifications`).
const AGENT_ALERT = 'agent.alert';

function primaryLink(n: NotificationView): NotificationLinkView | undefined {
  if (n.kind === AGENT_ALERT) return n.links[0];
  const link = n.links.find((l) => l.kind === 'document' && !l.gone) ?? n.links.find((l) => l.kind !== 'document') ?? n.links[0];
  // `settings` leads to the plans, which the app stores do not let the mobile app open: no button that does nothing.
  return link?.kind === 'settings' && isDoctilingApp() ? undefined : link;
}

export function InboxButton({ className = '' }: { className?: string }) {
  const { api, paths, locale, basePath } = useChat();
  const { t, language } = useLanguage();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationView[]>([]);
  // Until the list is loaded the badge is the stream's count; then it is the list's.
  const [loaded, setLoaded] = React.useState(false);
  const [badge, setBadge] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const [offerPush, setOfferPush] = React.useState(false);
  // A device that was turned on can be turned off from the same place (QA 2026-12-07).
  const [pushOn, setPushOn] = React.useState(false);
  const [enabling, setEnabling] = React.useState(false);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const busy = React.useRef(false);
  // What arrives after the chat opened shows up front (a toast with its action), not only on the bell.
  const seen = React.useRef(new Set<string>());
  const openedAt = React.useRef(Date.now());
  const announce = React.useRef<(n: NotificationView) => void>(() => undefined);

  const load = React.useCallback(async () => {
    if (!api.notifications) return;
    try {
      const view = await api.notifications();
      const fresh = view.items.filter((n) => !n.read && !seen.current.has(n.id) && Date.parse(n.createdAt) >= openedAt.current);
      for (const n of view.items) seen.current.add(n.id);
      setItems(view.items);
      if (fresh[0]) announce.current(fresh[0]);
      setLoaded(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api]);

  usePersonalRealtime(
    api,
    (e) => {
      if (e.type === 'resync' || e.signal.kind === 'notification') void load();
    },
    setBadge,
  );
  React.useEffect(() => {
    if (!open) return setConfirmClear(false);
    void load();
    void shouldOfferPush(basePath).then(setOfferPush);
    void pushIsOn(basePath).then(setPushOn);
  }, [open, load, basePath]);

  if (!api.notifications) return null;
  const unread = loaded ? items.filter((n) => !n.read).length : badge;

  const titleOf = (n: NotificationView) => {
    if (n.kind === AGENT_ALERT && typeof n.params.title === 'string') return n.params.title;
    // The chat's own copy of the studio titles; the access-link ones are named `link` here.
    const key = `inbox.titles.${n.titleKey.replace(/^notifications\./, '').replace(/^token\./, 'link.')}`;
    return hasKey(language, key) ? t(key, n.params) : t('inbox.generic');
  };

  const update = (action: 'read' | 'dismiss', target: { ids: string[] } | { all: true }) =>
    void api.updateNotifications?.(action, target).catch(() => undefined);

  const openItem = (n: NotificationView) => {
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      update('read', { ids: [n.id] });
    }
    const link = primaryLink(n);
    if (!link) return;
    if (link.gone) {
      toast.push({ message: t('inbox.gone') });
      return;
    }
    setOpen(false);
    if (link.kind === 'settings') {
      window.location.assign(`/${locale}/upgrade`);
      return;
    }
    const kbId = link.knowledgeBaseId ?? n.knowledgeBaseId;
    if (!kbId) return;
    navigate(link.kind === 'document' ? paths.document(kbId, link.id) : paths.conversation(kbId));
  };

  const dismiss = (id: string) => {
    setItems((prev) => prev.filter((n) => n.id !== id));
    update('dismiss', { ids: [id] });
  };

  // Owner 2026-12-05: empty the inbox in one go, after a confirmation.
  const dismissAll = () => {
    setItems([]);
    setConfirmClear(false);
    update('dismiss', { all: true });
    toast.push({ message: t('inbox.clearedAll') });
  };

  const markAll = () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    update('read', { all: true });
  };

  const turnOnPush = async () => {
    if (busy.current) return;
    busy.current = true;
    setEnabling(true);
    try {
      const result = await enablePush(api, basePath);
      if (result === 'enabled') {
        setOfferPush(false);
        setPushOn(true);
      }
      toast.push({ message: t(`inbox.push.${result}`), kind: result === 'enabled' ? 'info' : 'error' });
    } finally {
      busy.current = false;
      setEnabling(false);
    }
  };

  const turnOffPush = async () => {
    if (busy.current) return;
    busy.current = true;
    setEnabling(true);
    try {
      const off = await disablePush(api, basePath);
      if (off) {
        setPushOn(false);
        setOfferPush(true);
      }
      toast.push({ message: t(off ? 'inbox.push.disabled' : 'inbox.push.disableFailed'), kind: off ? 'info' : 'error' });
    } finally {
      busy.current = false;
      setEnabling(false);
    }
  };

  announce.current = (n: NotificationView) => {
    const body = n.kind === AGENT_ALERT && typeof n.params.message === 'string' ? n.params.message : '';
    const link = primaryLink(n);
    toast.push({
      ...(body ? { title: titleOf(n), message: body } : { message: titleOf(n) }),
      duration: 15000,
      ...(link &&
        !link.gone && {
          action: { label: n.kind === AGENT_ALERT && typeof n.params.action === 'string' && n.params.action ? n.params.action : t('inbox.open_item'), onClick: () => openItem(n) },
        }),
    });
  };

  const label = unread > 0 ? t('inbox.openUnread', { count: unread }) : t('inbox.open');

  return (
    <>
      <span className={`relative inline-flex ${className}`} data-tour="inbox">
        <IconButton label={label} onClick={() => setOpen(true)} data-testid="inbox-open">
          <Bell strokeWidth={1.75} />
        </IconButton>
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1 top-1 min-w-[1.1rem] rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-[1.1rem] text-primary-foreground"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </span>
      <Sheet open={open} onOpenChange={setOpen} heading={t('inbox.title')}>
        <div className="flex flex-col gap-3">
          {offerPush && (
            <Button variant="outline" className="min-h-[44px] w-full" disabled={enabling} onClick={() => void turnOnPush()}>
              <BellRing className="mr-2 h-4 w-4" strokeWidth={1.75} />
              {t('inbox.push.enable')}
            </Button>
          )}
          {pushOn && !offerPush && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-1" data-testid="inbox-push-on">
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <BellRing className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {t('inbox.push.on')}
              </span>
              <Button variant="ghost" className="min-h-[44px]" disabled={enabling} onClick={() => void turnOffPush()}>
                <BellOff className="mr-2 h-4 w-4" strokeWidth={1.75} />
                {t('inbox.push.disable')}
              </Button>
            </div>
          )}
          {confirmClear ? (
            <div role="alert" className="grid gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3" data-testid="inbox-clear-confirm">
              <p className="text-sm">{t('inbox.clearConfirm', { count: items.length })}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="min-h-[44px]" onClick={() => setConfirmClear(false)}>
                  {t('app.cancel')}
                </Button>
                <Button variant="destructive" className="min-h-[44px]" onClick={dismissAll} data-testid="inbox-clear-yes">
                  {t('inbox.clearAll')}
                </Button>
              </div>
            </div>
          ) : (
            items.length > 0 && (
              <div className="flex flex-wrap justify-end gap-1">
                {unread > 0 && (
                  <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={markAll}>
                    <CheckCheck className="mr-2 h-4 w-4" strokeWidth={1.75} />
                    {t('inbox.markAllRead')}
                  </Button>
                )}
                <Button variant="ghost" size="sm" className="min-h-[44px] text-destructive hover:text-destructive" onClick={() => setConfirmClear(true)} data-testid="inbox-clear-all">
                  <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.75} />
                  {t('inbox.clearAll')}
                </Button>
              </div>
            )
          )}
          {failed && items.length === 0 ? (
            <p role="alert" className="text-sm text-destructive">{t('inbox.loadFailed')}</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('inbox.empty')}</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => {
                const alert = n.kind === AGENT_ALERT;
                const action = alert && typeof n.params.action === 'string' && n.params.action ? n.params.action : t('inbox.open_item');
                return (
                  <li key={n.id} className="flex items-start gap-2 py-3" data-testid="inbox-item">
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm ${n.read ? '' : 'font-semibold'}`}>
                        {!n.read && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" aria-hidden="true" />}
                        {titleOf(n)}
                      </p>
                      {alert && typeof n.params.message === 'string' && (
                        <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{n.params.message}</p>
                      )}
                      <p className="mt-0.5 text-xs text-muted-foreground">{new Date(n.createdAt).toLocaleString(language)}</p>
                      {primaryLink(n) && (
                        // A compact pill, not a full-width button (owner report 2026-12-06, phone).
                        <button
                          type="button"
                          className="mt-2 inline-flex h-8 max-w-full items-center rounded-full bg-primary/10 px-3 text-xs font-medium text-primary hover:bg-primary/15"
                          onClick={() => openItem(n)}
                          data-testid="inbox-item-action"
                        >
                          <span className="truncate">{action}</span>
                        </button>
                      )}
                    </div>
                    <IconButton label={t('inbox.dismiss')} onClick={() => dismiss(n.id)}>
                      <X strokeWidth={1.75} />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Sheet>
    </>
  );
}
