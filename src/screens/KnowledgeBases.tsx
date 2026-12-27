import * as React from 'react';
import { BookOpen, ChevronRight, Hourglass, LayoutDashboard, Layers, Loader2, PanelLeftClose, Plus, RefreshCw, Settings as SettingsIcon } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { BrandMark } from '../components/BrandMark';
import { HomeComposer } from '../components/HomeComposer';
import { IconButton } from '../components/IconButton';
import { InboxButton } from '../components/Inbox';
import { InstallButton } from '../components/InstallButton';
import { OfflineBanner } from '../components/OfflineBanner';
import { IosInstallHint } from '../components/IosInstallHint';
import { NewKnowledgeBaseSheet } from '../components/NewKnowledgeBaseSheet';
import { Tour } from '../components/Tour';
import { NativeHome } from '../components/native/NativeHome';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type KnowledgeBaseItem } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { setPendingBadge } from '../lib/badge';
import { useNativeLook } from '../lib/install';
import { reportNetworkFailure, reportNetworkSuccess } from '../lib/online';
import { onKbsChanged } from '../lib/kbs-changed';
import { navigate } from '../lib/router';
import { useRealtime } from '../lib/realtime';
import { WelcomeIntro } from './Welcome';
import { getPrefs, setPrefs } from '../lib/storage';

// Grouping by access (a view preference, not a rule: the server already decided
// the role). Order: what the person manages, then collaborates on, then reads.
const GROUPS = [
  { key: 'manage', roles: ['owner', 'admin'] },
  { key: 'collaborate', roles: ['collaborator'] },
  { key: 'read', roles: ['reader'] },
] as const satisfies ReadonlyArray<{ key: string; roles: ReadonlyArray<KnowledgeBaseItem['role']> }>;

type Props = {
  /**
   * `screen` (default): the mobile screen, one at a time (`<main class="app-shell">`).
   * `sidebar`: the left column of the desktop shell (`<nav>`), with the open base highlighted.
   */
  variant?: 'screen' | 'sidebar';
  /** Desktop sidebar: hides the column (the shell shows a rail to bring it back). */
  onCollapse?: () => void;
  /** The base open in the right column (desktop); highlighted with `aria-current="page"`. */
  selectedId?: string;
};

export function KnowledgeBases({ variant = 'screen', selectedId, onCollapse }: Props) {
  const { t } = useLanguage();
  const { api, paths, studioHref } = useChat();
  const [items, setItems] = React.useState<KnowledgeBaseItem[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [grouped, setGrouped] = React.useState(() => getPrefs().groupBy === 'access');
  const [creating, setCreating] = React.useState(false);
  const listRef = React.useRef<HTMLDivElement>(null);
  const sidebar = variant === 'sidebar';
  const native = useNativeLook();

  const toggleGrouped = () => {
    const next = !grouped;
    setGrouped(next);
    setPrefs({ groupBy: next ? 'access' : 'none' });
  };

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.knowledgeBases();
      reportNetworkSuccess();
      setItems(res.items);
      setPendingBadge(res.items.filter((kb) => kb.hasPending).length);
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'network') reportNetworkFailure();
      if (!(e instanceof ApiError && (e.status === 401 || e.code === 'chat_disabled'))) setError(t('kb.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [api, t]);

  React.useEffect(() => {
    void load();
    // FR: reload when the app comes back to the foreground.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    const off = onKbsChanged(() => void load());
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      off();
    };
  }, [load]);

  // Spec 072: the open base's document count follows its changes (an agent deletion, a new document),
  // from the stream or from the conversation's own writes (owner 2026-12-03: the count stayed stale).
  useRealtime(api, selectedId ?? null, (event) => {
    if (event.type === 'resync' || event.signal.kind === 'kb.documents') void load();
  });

  // Keyboard navigation in the list (desktop): arrows, Home and End move the focus
  // between bases; Enter/Space activate the focused button natively.
  const onListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-kb]') ?? []);
    if (buttons.length === 0) return;
    const index = buttons.findIndex((b) => b === document.activeElement);
    let next = index;
    if (e.key === 'ArrowDown') next = Math.min(buttons.length - 1, index + 1);
    if (e.key === 'ArrowUp') next = Math.max(0, index - 1);
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = buttons.length - 1;
    e.preventDefault();
    buttons[next]?.focus();
  };

  const renderItem = (kb: KnowledgeBaseItem) => {
    const selected = sidebar && kb.id === selectedId;
    return (
      <li key={kb.id}>
        <button
          type="button"
          data-kb={kb.id}
          aria-current={selected ? 'page' : undefined}
          className={`flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
            selected ? 'bg-muted border-l-2 border-primary pl-[14px]' : ''
          }`}
          onClick={() => {
            setPrefs({ lastKbId: kb.id });
            navigate(paths.conversation(kb.id));
          }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{kb.name}</span>
              {!grouped && (
                <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">{t(`kb.role.${kb.role}`)}</span>
              )}
            </div>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {kb.description || (kb.documentCount === 1 ? t('kb.documentsOne') : t('kb.documents', { count: kb.documentCount }))}
            </p>
            {(kb.hasPending || kb.isRunning) && (
              <p className="mt-1 flex items-center gap-1 text-xs text-primary">
                {kb.isRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Hourglass className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                )}
                {kb.isRunning ? t('kb.running') : t('kb.pending')}
              </p>
            )}
          </div>
          {!sidebar && <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />}
        </button>
      </li>
    );
  };

  if (native && !sidebar) return <NativeHome items={items} error={error} loading={loading} onReload={() => void load()} />;

  const Root: 'main' | 'nav' = sidebar ? 'nav' : 'main';
  return (
    <Root className={sidebar ? 'flex h-full min-h-0 flex-col' : 'app-shell'} aria-label={sidebar ? t('kb.title') : undefined}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        {/* Owner 2026-12-03: only the mark; it takes you to the chat's home (the base list), never the studio. */}
        <h1 className="sr-only">{t('kb.title')}</h1>
        <a
          href={paths.kbs()}
          onClick={(e) => {
            e.preventDefault();
            navigate(paths.kbs());
          }}
          aria-label={t('kb.home')}
          data-testid="brand-home"
          className="-ml-1.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="h-8 w-8 shrink-0" />
        </a>
        <div className="flex shrink-0 items-center">
          <IconButton label={t('kb.create.open')} onClick={() => setCreating(true)} data-testid="new-kb" data-tour="new-kb">
            <Plus strokeWidth={1.75} />
          </IconButton>
          <IconButton label={grouped ? t('kb.ungroup') : t('kb.group')} onClick={toggleGrouped} aria-pressed={grouped}>
            <Layers strokeWidth={1.75} />
          </IconButton>
          <IconButton label={t('kb.refresh')} onClick={() => void load()} disabled={loading}>
            <RefreshCw className={loading ? 'animate-spin' : ''} strokeWidth={1.75} />
          </IconButton>
          <InboxButton />
          <IconButton label={t('app.openSettings')} onClick={() => navigate(paths.settings())} data-tour="settings">
            <SettingsIcon strokeWidth={1.75} />
          </IconButton>
          {sidebar && onCollapse && (
            <IconButton label={t('sidebar.hide')} onClick={onCollapse} data-testid="sidebar-hide">
              <PanelLeftClose strokeWidth={1.75} />
            </IconButton>
          )}
        </div>
      </header>
      <OfflineBanner onRetry={() => void load()} />
      <div className="scroll-area">
        <div className="px-4 pt-3 empty:hidden">
          <InstallButton full />
        </div>
        <IosInstallHint />
        {/* Phone: the same welcome as the desktop's right column, above the list (or the empty state);
            drawn at once, so arriving from the studio shows the page, not a loading line. */}
        {!sidebar && !error && <WelcomeIntro stacked />}
        {items === null && !error && (
          <div role="status" aria-label={t('app.loading')} className="divide-y divide-border border-t border-border" data-testid="kb-loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex min-h-[64px] flex-col justify-center gap-2 px-4 py-3" aria-hidden="true">
                <div className="h-4 w-2/5 animate-pulse rounded bg-muted" />
                <div className="h-3 w-3/5 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        )}
        {error && (
          <div className="px-4 py-8 text-center">
            <p role="alert" className="text-destructive">
              {error}
            </p>
            <button type="button" className="mt-3 min-h-[44px] px-4 font-medium text-primary" onClick={() => void load()}>
              {t('app.retry')}
            </button>
          </div>
        )}
        {items && items.length === 0 && (
          <section className={`flex flex-col items-center px-8 text-center ${sidebar ? 'py-16' : 'border-t border-border py-8'}`} data-testid="kb-empty">
            <BookOpen className="h-10 w-10 text-muted-foreground" strokeWidth={1.25} aria-hidden="true" />
            <h2 className="mt-4 font-display text-lg font-semibold">{t('kb.empty.title')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t('kb.empty.body')}</p>
            <Button variant="outline" size="lg" className="mt-4" onClick={() => setCreating(true)}>
              <Plus strokeWidth={1.75} aria-hidden="true" />
              {t('kb.create.open')}
            </Button>
          </section>
        )}
        {items && items.length > 0 && (
          <div ref={listRef} onKeyDown={onListKeyDown} data-tour="kb-list">
            {!sidebar && (
              <h2 className="border-y border-border px-4 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('home.yourBases')}</h2>
            )}
            {grouped ? (
              GROUPS.map((g) => {
                const members = items.filter((kb) => (g.roles as ReadonlyArray<string>).includes(kb.role));
                if (members.length === 0) return null;
                const headingId = `kb-group-${g.key}`;
                return (
                  <section key={g.key} aria-labelledby={headingId} data-testid={headingId}>
                    <h2 id={headingId} className="sticky top-0 z-[1] flex items-center justify-between border-b border-border bg-background/95 px-4 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground backdrop-blur">
                      <span>{t(`kb.groups.${g.key}`)}</span>
                      <span className="tabular-nums">{members.length}</span>
                    </h2>
                    <ul className="divide-y divide-border">{members.map(renderItem)}</ul>
                  </section>
                );
              })
            ) : (
              <ul className="divide-y divide-border">{items.map(renderItem)}</ul>
            )}
          </div>
        )}
      </div>
      {/* Phone: the home's prompt bar (search / ask) pinned under the list; the desktop has it in the right column. */}
      {/* Mounted once the list is in: the first frame of a desktop is the phone shell, and the composer
          consumes the launch URL (?mode=, share) when it mounts. */}
      {!sidebar && items && (
        <div className="safe-bottom border-t border-border bg-background px-3 pt-2" data-tour="home-composer">
          <HomeComposer items={items} />
        </div>
      )}
      {/* Owner 2026-12-05: on a desktop the studio is one click away, at the foot of the list, in the same window. */}
      {sidebar && (
        <div className="border-t border-border p-2">
          <a
            href={studioHref}
            onClick={() => setPrefs({ entry: 'studio' })}
            data-testid="sidebar-go-to-studio"
            data-tour="go-to-studio"
            className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {t('settings.goToStudio')}
          </a>
        </div>
      )}
      <NewKnowledgeBaseSheet open={creating} onOpenChange={setCreating} />
      {items && <Tour id="home" />}
    </Root>
  );
}
