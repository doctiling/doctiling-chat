import * as React from 'react';
import { ArrowUp, BookOpen, Loader2, MessageSquare, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { BrandMark } from '../BrandMark';
import { DocTypeIcon } from '../DocTypeIcon';
import { ASK_PARAM } from '../HomeComposer';
import { IconButton } from '../IconButton';
import { InboxButton } from '../Inbox';
import { KbMenuSheet } from '../KbMenuSheet';
import { NewKnowledgeBaseSheet } from '../NewKnowledgeBaseSheet';
import { OfflineBanner } from '../OfflineBanner';
import { Tour } from '../Tour';
import { SearchPill } from './SearchPill';
import { useLanguage } from '../../i18n/use-language';
import type { KnowledgeBaseItem } from '../../lib/api';
import { useChat } from '../../lib/chat-context';
import { useHomeSearch, useOpenResult } from '../../lib/home-search';
import { cardTint, dayPart, longDay } from '../../lib/native-look';
import { navigate } from '../../lib/router';
import { getPrefs, setPrefs } from '../../lib/storage';

type Props = { items: KnowledgeBaseItem[] | null; error: string | null; loading: boolean; onReload: () => void };

type Filter = 'all' | 'manage' | 'collaborate' | 'read';
const FILTERS = ['manage', 'collaborate', 'read'] as const;
const GROUP_OF = { owner: 'manage', admin: 'manage', collaborator: 'collaborate', reader: 'read' } as const;

const inFilter = (kb: KnowledgeBaseItem, key: Filter) => key === 'all' || GROUP_OF[kb.role] === key;

function Chip({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-medium ${selected ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
    >
      {label}
    </button>
  );
}

function BaseCard({ kb, onOpen, onMore }: { kb: KnowledgeBaseItem; onOpen: () => void; onMore: () => void }) {
  const { t } = useLanguage();
  const documents = kb.documentCount === 1 ? t('kb.documentsOne') : t('kb.documents', { count: kb.documentCount });
  return (
    <li className={`native-card native-tint-${cardTint(kb.id)} flex min-h-[80px] items-center rounded-2xl pr-3`}>
      <button type="button" data-kb={kb.id} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-2xl py-3 pl-4 pr-3 text-left">
        <span className="native-tile flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-display text-xl font-semibold" aria-hidden="true">
          {kb.name.trim().charAt(0).toUpperCase() || '·'}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-base font-semibold leading-[21px]">{kb.name}</span>
          <span className="text-xs leading-[18px] text-muted-foreground">
            {t(`kb.role.${kb.role}`)} · {documents}
          </span>
          {(kb.isRunning || kb.hasPending) && (
            <span className="flex items-center gap-1 text-xs font-semibold leading-[18px]">
              {kb.isRunning && <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2.4} aria-hidden="true" />}
              {t(kb.isRunning ? 'kb.running' : 'kb.pending')}
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        aria-label={t('home.more', { name: kb.name })}
        onClick={onMore}
        className="native-tile native-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
          <circle cx="10" cy="4.4" r="1.6" />
          <circle cx="10" cy="10" r="1.6" />
          <circle cx="10" cy="15.6" r="1.6" />
        </svg>
      </button>
    </li>
  );
}

function SearchResults({ items, query }: { items: KnowledgeBaseItem[]; query: string }) {
  const { t } = useLanguage();
  const { api, paths } = useChat();
  const { results } = useHomeSearch(items, query);
  const open = useOpenResult();
  const [creating, setCreating] = React.useState(false);
  // The question goes to the base opened last, which is what a person comes back to.
  const last = getPrefs().lastKbId;
  const target = items.find((kb) => kb.id === last) ?? items[0];
  const ROW = 'native-line native-press flex min-h-[64px] w-full items-center gap-3 rounded-2xl bg-card px-4 py-2.5 text-left';
  return (
    <div className="flex flex-col gap-2" data-testid="home-results">
      {results.map((r) => (
        <button key={r.kind === 'kb' ? r.kb.id : `${r.kb.id}-${r.doc.id}`} type="button" onClick={() => open(r)} className={ROW}>
          {r.kind === 'kb' ? (
            <BookOpen className="h-5 w-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
          ) : (
            <DocTypeIcon type={r.doc.type} className="h-5 w-5 shrink-0 text-accent" />
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base font-semibold leading-[21px]">{r.kind === 'kb' ? r.kb.name : r.doc.title}</span>
            <span className="block truncate text-sm text-muted-foreground">{r.kind === 'kb' ? t('home.search.base') : r.kb.name}</span>
          </span>
        </button>
      ))}
      {results.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{t('home.search.noMatch', { query })}</p>}
      {target && (
        <button
          type="button"
          data-testid="home-ask"
          onClick={() => {
            setPrefs({ lastKbId: target.id });
            navigate(`${paths.conversation(target.id)}?${ASK_PARAM}=${encodeURIComponent(query)}`);
          }}
          className={ROW}
        >
          <MessageSquare className="h-5 w-5 shrink-0 text-accent" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base font-semibold leading-[21px]">{query}</span>
            <span className="block truncate text-sm text-muted-foreground">{t('home.askBase', { name: target.name })}</span>
          </span>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground" aria-hidden="true">
            <ArrowUp className="h-5 w-5" strokeWidth={2.2} />
          </span>
        </button>
      )}
      {results.length === 0 && api.createKnowledgeBase && (
        <button type="button" onClick={() => setCreating(true)} className="min-h-[44px] self-center px-4 text-base font-semibold text-accent" data-testid="home-create-kb">
          {t('home.search.createBase', { name: query })}
        </button>
      )}
      <NewKnowledgeBaseSheet open={creating} onOpenChange={setCreating} initialName={query} />
    </div>
  );
}

/** The chat home inside the mobile app, drawn like the app's own "Bases" tab (doctiling-mobile, src/app/(tabs)). */
export function NativeHome({ items, error, loading, onReload }: Props) {
  const { t, language } = useLanguage();
  const { api, paths, locale } = useChat();
  const [name, setName] = React.useState('');
  const [text, setText] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('all');
  const [creating, setCreating] = React.useState(false);
  const [menuOf, setMenuOf] = React.useState<KnowledgeBaseItem | null>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  React.useEffect(() => {
    let cancelled = false;
    api.me().then(
      (me) => !cancelled && setName(me.name?.trim() || me.email),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [api]);

  const now = new Date();
  const hello = t(`home.greeting.${dayPart(now.getHours())}`);
  const first = name.includes('@') ? '' : name.split(/\s+/)[0];
  const query = text.trim();
  const searching = query.length >= 2;
  const filters = FILTERS.filter((f) => items?.some((kb) => inFilter(kb, f)));
  const active: Filter = filters.length > 1 && filters.some((f) => f === filter) ? filter : 'all';
  const shown = (items ?? []).filter((kb) => inFilter(kb, active));

  return (
    <main className="app-shell">
      <header className="flex items-center justify-between pl-4" data-native-home="">
        <div className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8 shrink-0" />
          <h1 className="font-display text-xl font-semibold">Doctiling</h1>
        </div>
        <div className="flex shrink-0 items-center">
          <IconButton label={t('kb.refresh')} tooltip={false} onClick={onReload} disabled={loading}>
            <RefreshCw className={loading ? 'animate-spin' : ''} />
          </IconButton>
          <InboxButton />
          <IconButton label={t('app.openSettings')} tooltip={false} onClick={() => navigate(paths.settings())} data-tour="settings">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-base font-semibold text-accent-foreground">
              {name.charAt(0).toUpperCase() || '·'}
            </span>
          </IconButton>
        </div>
      </header>
      <OfflineBanner onRetry={onReload} />
      <div className="scroll-area">
        <div className="flex min-h-full flex-col gap-4 px-4 pb-[88px] pt-2">
          <div>
            <h2 className="font-display text-2xl font-semibold leading-[30px]">{first ? `${hello}, ${first}` : hello}</h2>
            <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{longDay(now, language)}</p>
          </div>
          {items && items.length > 0 && (
            <div className="flex" data-tour="home-composer">
              <SearchPill value={text} onValueChange={setText} placeholder={t('home.searchNative')} clearLabel={t('home.clearSearch')} />
            </div>
          )}
          {!searching && filters.length > 1 && (
            <div className="native-no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4">
              <Chip label={t('home.all')} selected={active === 'all'} onSelect={() => setFilter('all')} />
              {filters.map((f) => (
                <Chip key={f} label={t(`kb.groups.${f}`)} selected={active === f} onSelect={() => setFilter(f)} />
              ))}
            </div>
          )}
          {items === null && !error && (
            <div role="status" aria-label={t('app.loading')} className="flex flex-1 items-center justify-center" data-testid="kb-loading">
              <span className="native-spinner text-accent" aria-hidden="true" />
            </div>
          )}
          {error && (
            <div className="py-6 text-center">
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <button type="button" className="min-h-[44px] px-4 text-base font-semibold text-accent" onClick={onReload}>
                {t('app.retry')}
              </button>
            </div>
          )}
          {items && items.length === 0 && (
            <section className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center" data-testid="kb-empty">
              <BrandMark className="h-16 w-16" />
              <h2 className="font-display text-2xl font-semibold">{t('kb.empty.title')}</h2>
              <p className="text-sm leading-[21px] text-muted-foreground">{t('kb.empty.body')}</p>
            </section>
          )}
          {searching && items ? (
            <SearchResults items={items} query={query} />
          ) : (
            shown.length > 0 && (
              <ul className="flex flex-col gap-2" data-tour="kb-list">
                {shown.map((kb) => (
                  <BaseCard
                    key={kb.id}
                    kb={kb}
                    onOpen={() => {
                      setPrefs({ lastKbId: kb.id });
                      navigate(paths.conversation(kb.id));
                    }}
                    onMore={() => {
                      setMenuOf(kb);
                      setMenuOpen(true);
                    }}
                  />
                ))}
              </ul>
            )
          )}
        </div>
      </div>
      {!searching && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
          <Button
            onClick={() => setCreating(true)}
            data-testid="new-kb"
            data-tour="new-kb"
            className="native-press pointer-events-auto h-14 bg-accent px-6 text-base font-semibold text-accent-foreground shadow-[0_3px_6px_rgba(0,0,0,0.2)] hover:bg-accent [&_svg]:size-[18px]"
          >
            <Plus strokeWidth={2.6} aria-hidden="true" />
            {t('kb.create.open')}
          </Button>
        </div>
      )}
      {menuOf && (
        <KbMenuSheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
          kbId={menuOf.id}
          kbName={menuOf.name}
          role={menuOf.role}
          links={{
            wiki: menuOf.wikiId ? `/${locale}/p/${encodeURIComponent(menuOf.wikiId)}` : undefined,
            publicChat: menuOf.publicChatSlug ? `/${locale}/c/${encodeURIComponent(menuOf.publicChatSlug)}` : undefined,
          }}
        />
      )}
      <NewKnowledgeBaseSheet open={creating} onOpenChange={setCreating} />
      {items && <Tour id="home" />}
    </main>
  );
}
