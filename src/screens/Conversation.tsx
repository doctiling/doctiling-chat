import * as React from 'react';
import { ArrowLeft, FileText, Files, MoreVertical, Share2, Trash2 } from 'lucide-react';
import { Badge } from '@doctiling/ui/atoms/badge';
import { Button } from '@doctiling/ui/atoms/button';
import { SimpleTooltip } from '@doctiling/ui/molecules/tooltip';
import { Composer } from '../components/Composer';
import { ASK_PARAM } from '../components/HomeComposer';
import { NewDocumentSheet } from '../components/NewDocumentSheet';
import { ConfirmCard } from '../components/ConfirmCard';
import { IconButton } from '../components/IconButton';
import { InboxButton } from '../components/Inbox';
import { KbMenuSheet } from '../components/KbMenuSheet';
import { ShareSheet } from '../components/ShareSheet';
import { OfflineBanner } from '../components/OfflineBanner';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { TurnList, type LiveState } from '../components/TurnList';
import { TurnChangeBar } from '../components/TurnChangeBar';
import { JobCreatedCard, JobsSheet } from '../components/Jobs';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import {
  ApiError,
  readNdjson,
  type Activity,
  type AgentBody,
  type AgentEvent,
  type Pending,
  type SessionAccess,
  type Turn,
  type TurnChange,
  type TurnReference,
} from '../lib/api';
import { useChat } from '../lib/chat-context';
import { useDocuments } from '../lib/documents';
import { appliedSignals, emitLocal } from '../lib/realtime';
import { announceKbsChanged } from '../lib/kbs-changed';
import { useIsDesktop } from '../lib/media';
import { canCreateDocuments } from '../lib/new-document';
import { reportNetworkFailure, reportNetworkSuccess } from '../lib/online';
import { navigate } from '../lib/router';
import { Documents } from './Documents';
import { SourceSheet } from './SourceSheet';
import { Tour } from '../components/Tour';
import { DocumentsIcon } from '../components/native/DocumentsIcon';
import { NativeEmpty } from '../components/native/NativeEmpty';
import { OptionsSheet } from '../components/native/OptionsSheet';
import { useNativeLook } from '../lib/install';
import { withQuote, type ReplyQuote } from '../lib/reply';

type Props = {
  kbId: string;
  docId?: string;
  kbName?: string;
  /** Desktop: the documents list is open in the side panel (route /kb/:id/docs); the header toggle flips it. */
  docsOpen?: boolean;
  /** Public mode (web spec 076): the instance keeps visitor questions this many days; 0 = it does not. */
  retentionDays?: number;
};

const uid = () => `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// Same state machine as web's useKbAgent, without Next: one run at a time per
// screen (ref guard), AbortController to stop, no automatic reconnection.
/** How close to the end of the conversation still counts as "reading the latest" (the list keeps following). */
const STICK_TO_END_PX = 96;

/** Web spec 094 FR-008: from this many messages of the person, suggest a fresh conversation. */
export const LONG_CONVERSATION = 40;

type ProposedJob = { id: string; title: string };

/** The jobs each turn proposed (an applied schedule_job in the session's actions), by turn. */
export function proposedJobs(actions: unknown[] | undefined): Map<string, ProposedJob[]> {
  const byTurn = new Map<string, ProposedJob[]>();
  for (const raw of actions ?? []) {
    const a = raw as { toolName?: string; outcome?: string; targetKind?: string; targetId?: string; targetTitle?: string; turnId?: string };
    if (a.toolName !== 'schedule_job' || a.outcome !== 'applied' || a.targetKind !== 'job' || !a.targetId || !a.turnId) continue;
    const list = byTurn.get(a.turnId) ?? [];
    if (!list.some((j) => j.id === a.targetId)) list.push({ id: a.targetId, title: a.targetTitle ?? '' });
    byTurn.set(a.turnId, list);
  }
  return byTurn;
}

export function Conversation({ kbId, docId, kbName, docsOpen = false, retentionDays = 0 }: Props) {
  const { t, language } = useLanguage();
  const { api, paths, publicMode, locale } = useChat();
  const { push } = useToast();
  const desktop = useIsDesktop();
  const native = useNativeLook();
  const [reply, setReply] = React.useState<ReplyQuote | null>(null);
  const { items: documents, reload: reloadDocuments } = useDocuments(api, kbId);
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [access, setAccess] = React.useState<SessionAccess | null>(null);
  // Web spec 086 extension: what each agent turn changed, keyed by turn id (keep / undo).
  const [changes, setChanges] = React.useState<Map<string, TurnChange>>(() => new Map());
  // Web spec 045 FR-011 amendment 2026-12-06 d: the jobs each agent turn proposed, shown under its answer.
  const [jobsByTurn, setJobsByTurn] = React.useState<Map<string, ProposedJob[]>>(() => new Map());
  const [jobsOpen, setJobsOpen] = React.useState(false);
  // The server persists `content` only; the tags of a question keep showing after the
  // reload that follows a run by remembering them per question text (last one wins).
  const referencesByQuery = React.useRef(new Map<string, TurnReference[]>());
  const withReferences = React.useCallback((ts: Turn[]): Turn[] => {
    const map = referencesByQuery.current;
    if (map.size === 0) return ts;
    return ts.map((x) => (x.role === 'user' && !x.references && map.has(x.content) ? { ...x, references: map.get(x.content) } : x));
  }, []);
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [live, setLive] = React.useState<LiveState | null>(null);
  const [running, setRunning] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [clearOpen, setClearOpen] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  // Web spec 094: the server erased a conversation idle past its days; said until the next message.
  const [expired, setExpired] = React.useState(false);
  const userMessages = turns.filter((x) => x.role === 'user').length;
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [prefill, setPrefill] = React.useState<React.ComponentProps<typeof Composer>['prefill']>(null);
  const [resolvedName, setResolvedName] = React.useState<string | undefined>(kbName);
  // The base's published wiki and public chat, if any: links in the header (opened in a new tab).
  const [links, setLinks] = React.useState<{ wiki?: string; publicChat?: string }>({});
  React.useEffect(() => {
    if (kbName && publicMode) return;
    let cancelled = false;
    api
      .knowledgeBases()
      .then(({ items }) => {
        if (cancelled) return;
        const kb = items.find((k) => k.id === kbId);
        if (!kbName) setResolvedName(kb?.name);
        if (publicMode) return;
        setLinks({
          wiki: kb?.wikiId ? `/${locale}/p/${encodeURIComponent(kb.wikiId)}` : undefined,
          publicChat: kb?.publicChatSlug ? `/${locale}/c/${encodeURIComponent(kb.publicChatSlug)}` : undefined,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api, kbId, kbName, publicMode, locale]);
  const runGuard = React.useRef(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const errorText = React.useCallback(
    (code: string) => {
      const key = `conversation.errors.${code}`;
      return hasKey(language, key) || hasKey('en', key) ? t(key) : t('conversation.errors.unknown');
    },
    [language, t],
  );

  const silent = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.code === 'chat_disabled');

  // Spec 085 FR-011: the server's own key when the chat has it, else the cause, else «could not send».
  const causeText = React.useCallback(
    (e: ApiError) => {
      if (e.messageKey && (hasKey(language, e.messageKey) || hasKey('en', e.messageKey))) return t(e.messageKey);
      const key = `conversation.errors.${e.code}`;
      return hasKey(language, key) || hasKey('en', key) ? t(key) : t('conversation.errors.sendFailed');
    },
    [language, t],
  );

  const load = React.useCallback(async () => {
    try {
      const s = await api.session(kbId);
      reportNetworkSuccess();
      setTurns(withReferences(s.turns));
      setPending(s.pending);
      setRunning(s.isRunning);
      setAccess(s.access ?? null);
      setChanges(new Map((s.changes ?? []).map((c) => [c.turnId, c])));
      setJobsByTurn(proposedJobs(s.actions));
      if (s.expired) setExpired(true);
      setLoadError(false);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'network') reportNetworkFailure();
      if (e instanceof ApiError && e.status === 403) {
        push({ message: errorText('forbidden'), kind: 'error' });
        navigate(paths.kbs(), { replace: true });
        return;
      }
      if (!silent(e)) setLoadError(true);
    } finally {
      setLoaded(true);
    }
  }, [api, kbId, paths, push, errorText, withReferences]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const atEnd = React.useRef(true);
  const scrollToEnd = React.useCallback(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atEnd.current = true;
  }, []);
  React.useEffect(scrollToEnd, [turns.length, live?.text, pending, scrollToEnd]);
  // QA 2026-12-07 (C5): what lands under an answer after it (its sources, keep / undo, a job card, the listen
  // button) grew the list without a new turn, and stayed cut off below the fold. While the reader is at the end,
  // the list follows whatever makes it taller; once they scroll up to read, it leaves them there.
  const contentRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const scroller = listRef.current;
    const content = contentRef.current;
    if (!scroller || !content || typeof ResizeObserver === 'undefined') return;
    const onScroll = () => {
      atEnd.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < STICK_TO_END_PX;
    };
    const observer = new ResizeObserver(() => {
      if (atEnd.current) scroller.scrollTop = scroller.scrollHeight;
    });
    scroller.addEventListener('scroll', onScroll, { passive: true });
    observer.observe(content);
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [loaded]);

  const run = React.useCallback(
    async (body: AgentBody) => {
      if (runGuard.current) return;
      runGuard.current = true;
      setRunning(true);
      setNotice(null);
      const controller = new AbortController();
      abortRef.current = controller;
      const userTurnId = uid();
      if ('query' in body) {
        const ids = body.referencedDocumentIds ?? [];
        const references = ids
          .map((id) => documents?.find((d) => d.id === id))
          .filter((d): d is NonNullable<typeof d> => !!d)
          .map((d) => ({ id: d.id, title: d.title }));
        if (references.length) referencesByQuery.current.set(body.query, references);
        setTurns((ts) => [...ts, { id: userTurnId, role: 'user', content: body.query, references: references.length ? references : undefined }]);
        setExpired(false);
      } else {
        setPending(null);
      }
      const state: LiveState = { text: '', activity: [], thinking: true };
      let interrupted = false;
      setLive({ ...state });
      let sawDone = false;
      try {
        // QA 2026-12-07 (C3): the agent and the base's refusals answer in the chat's language, not the browser's.
        const res = await api.agent(kbId, 'query' in body ? { ...body, locale: language } : body, controller.signal);
        reportNetworkSuccess();
        for await (const ev of readNdjson<AgentEvent>(res)) {
          switch (ev.status) {
            case 'Thinking':
              state.thinking = true;
              break;
            case 'Tool':
              if (ev.activity) state.activity = [...state.activity, ev.activity as Activity];
              // Text written before a tool step and after it are separate paragraphs.
              if (state.text && !/\n\s*$/.test(state.text)) state.text += '\n\n';
              break;
            case 'Streaming':
              if (ev.analysisChunk) state.text += ev.analysisChunk;
              break;
            case 'Confirm':
              if (ev.pending) setPending(ev.pending);
              break;
            case 'Truncated':
              setNotice(t('conversation.truncated'));
              break;
            case 'Notice':
              if (ev.noticeKey) {
                const leaf = ev.noticeKey.split('.').pop() ?? '';
                const key = `conversation.${leaf}`;
                setNotice(hasKey(language, key) || hasKey('en', key) ? t(key) : null);
              }
              break;
            case 'Error':
              push({ message: errorText(ev.error?.code ?? 'unknown'), kind: 'error', duration: 8000 });
              break;
            case 'Applied':
              // Spec 072: the agent's write must show in the list and in an open document now,
              // not after a reload (the owner's bug: a created document missing from the list).
              for (const signal of appliedSignals(kbId, ev.action)) emitLocal(api, signal);
              sawDone = true;
              break;
            case 'Done':
              sawDone = true;
              break;
          }
          setLive({ ...state });
        }
      } catch (e) {
        if (e instanceof ApiError) {
          if (e.code === 'aborted') {
            /* stopped by the person */
          } else if (e.code === 'network') {
            reportNetworkFailure();
            push({ message: errorText('network'), kind: 'error' });
          } else if (e.status === 409 || e.status === 403 || e.status === 400 || (publicMode && (e.status === 429 || e.status === 404))) {
            // A 409 means the user turn never reached the server: drop the optimistic copy.
            if ('query' in body) setTurns((ts) => ts.filter((x) => x.id !== userTurnId));
            setNotice(errorText(e.code));
          } else if (!silent(e)) {
            push({ message: causeText(e), kind: 'error' });
          }
        } else if ((e as Error)?.name !== 'AbortError') {
          // Spec 085 FR-009: the stream broke mid-answer (a TypeError from the reader): say so, keep what arrived.
          reportNetworkFailure();
          push({ message: errorText('network'), kind: 'error' });
          interrupted = true;
        }
      } finally {
        if (state.text || state.activity.length) {
          setTurns((ts) => [
            ...ts,
            { id: uid(), role: 'agent', content: state.text, activity: state.activity, ...(interrupted ? { interrupted } : {}) },
          ]);
        }
        setLive(null);
        setRunning(false);
        abortRef.current = null;
        runGuard.current = false;
        // Reconcile with the server's truth (ids, pending, persisted turns).
        if (sawDone || !controller.signal.aborted) void load();
        // The base list may have reloaded mid-turn (a document the agent wrote) and still shows "working on a
        // request": the turn is over, so it asks the server again (owner 2026-12-05).
        announceKbsChanged();
      }
    },
    [api, kbId, t, language, push, errorText, load, documents, publicMode],
  );

  // A question handed over from the home's prompt bar (`?ask=`): sent once the session is loaded
  // and idle, then dropped from the URL so a reload or a back does not ask it again.
  const askHandled = React.useRef(false);
  React.useEffect(() => {
    if (askHandled.current || !loaded || loadError || running || pending) return;
    const url = new URL(window.location.href);
    const ask = url.searchParams.get(ASK_PARAM)?.trim();
    askHandled.current = true;
    if (!ask) return;
    url.searchParams.delete(ASK_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    void run({ query: ask });
  }, [loaded, loadError, running, pending, run]);

  // Mobile app: a suggestion is a question of its own, sent as it is.
  const ask = React.useCallback((query: string) => void run({ query, ...(docId && !publicMode ? { activeDocumentId: docId } : {}) }), [run, docId, publicMode]);

  const stop = React.useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const clear = React.useCallback(async () => {
    try {
      await api.clearSession(kbId);
      setTurns([]);
      setReply(null);
      setPending(null);
      setNotice(null);
      setClearOpen(false);
    } catch (e) {
      setClearOpen(false);
      if (e instanceof ApiError && e.status === 409) push({ message: errorText('clearFailed'), kind: 'error' });
      else if (!silent(e)) push({ message: errorText('unknown'), kind: 'error' });
    }
  }, [api, kbId, push, errorText]);

  // Keep or undo one turn's changes; the session is reloaded either way (another tab may have decided).
  const decideChanges = React.useCallback(
    async (change: TurnChange, action: 'keep' | 'undo') => {
      if (!api.turnChanges) return;
      try {
        const result = await api.turnChanges(kbId, change.turnId, action);
        if (action === 'undo') {
          // An undo can bring a deleted document back or remove a created one: the list and counts follow too.
          emitLocal(api, { kind: 'kb.documents', kbId });
          for (const d of change.documents) emitLocal(api, { kind: 'doc.changed', kbId, docId: d.id });
          push({
            message:
              result.skipped > 0
                ? t('conversation.changes.undoneSkipped', { count: result.skipped })
                : t('conversation.changes.undone'),
          });
        }
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) push({ message: errorText('changes_closed'), kind: 'error' });
        else if (!silent(e)) push({ message: t('conversation.changes.failed'), kind: 'error' });
      }
      await load();
    },
    [api, kbId, push, t, errorText, load],
  );

  const hrefFor = React.useCallback((id: string) => paths.document(kbId, id), [paths, kbId]);
  const titleFor = React.useCallback((id: string) => documents?.find((d) => d.id === id)?.title, [documents]);
  const openDoc = React.useCallback((href: string) => navigate(href), []);
  const readOnly = access?.canWrite === false;
  const openTitle = docId && !publicMode ? documents?.find((d) => d.id === docId)?.title : undefined;
  // Mobile: the icon opens the Documents screen. Desktop: it toggles the list in the side panel.
  const toggleDocs = () => navigate(docsOpen ? paths.conversation(kbId) : paths.documents(kbId));

  // One column on a phone. From md the conversation column (header, turns,
  // composer) sits next to the source panel when a document is open; the
  // content is centred at ~760 px so long answers stay readable on wide screens.
  return (
    <main className="app-shell">
      <div className="flex min-h-0 flex-1 flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-1 border-b border-border px-2 py-1.5 md:px-4">
        {!publicMode && (
          <IconButton label={t('app.back')} onClick={() => navigate(paths.kbs())} className="md:hidden">
            <ArrowLeft strokeWidth={1.75} />
          </IconButton>
        )}
        <h1 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{resolvedName ?? t('kb.title')}</h1>
        {readOnly && (
          <SimpleTooltip label={t('conversation.readOnly')} side="bottom">
            <Badge variant="secondary" tabIndex={0} data-testid="read-only-badge" className="shrink-0 cursor-default font-medium">
              {t('conversation.readOnlyBadge')}
            </Badge>
          </SimpleTooltip>
        )}
        {!publicMode && (
          <IconButton label={docsOpen ? t('documents.close') : t('documents.title')} onClick={toggleDocs} aria-pressed={desktop ? docsOpen : undefined} data-tour="documents">
            {native ? <DocumentsIcon /> : <Files strokeWidth={1.75} />}
          </IconButton>
        )}
        {/* Owner 2026-12-03: the public chat shares itself, like the published wiki. */}
        {publicMode && (
          <IconButton label={t('share.open')} onClick={() => setSharing(true)} data-testid="public-share">
            <Share2 strokeWidth={1.75} />
          </IconButton>
        )}
        {/* In the mobile app it waits behind the composer's +, like in the app's own chat. */}
        {!native && (
          <IconButton label={t('conversation.clear')} onClick={() => setClearOpen(true)} disabled={running || turns.length === 0}>
            <Trash2 strokeWidth={1.75} />
          </IconButton>
        )}
        {/* Web spec 095: on a phone the base list is not on screen, so the inbox travels with the conversation. */}
        {!publicMode && <InboxButton className="md:hidden" />}
        {/* The rest about the base (published links, its instructions, MCP tokens, chat settings) lives behind ⋮. */}
        {!publicMode && (
          <IconButton label={t('kb.menu.open')} onClick={() => setMenuOpen(true)} data-testid="kb-menu-open" data-tour="kb-menu">
            <MoreVertical strokeWidth={1.75} />
          </IconButton>
        )}
      </header>
      {publicMode && (
        <ShareSheet open={sharing} onOpenChange={setSharing} url={typeof window === 'undefined' ? '' : window.location.pathname} name={resolvedName ?? t('kb.title')} />
      )}
      {!publicMode && <KbMenuSheet open={menuOpen} onOpenChange={setMenuOpen} kbId={kbId} role={access?.role} links={links} kbName={resolvedName} />}
      {!publicMode && api.jobs && <JobsSheet kbId={kbId} open={jobsOpen} onOpenChange={setJobsOpen} />}
      <OfflineBanner onRetry={() => void load()} />
      {!publicMode && expired && (
        <p role="note" data-testid="conversation-expired" className="border-b border-border bg-muted/50 px-4 py-2 text-center text-xs text-muted-foreground">
          {t('conversation.expired')}
        </p>
      )}
      {!publicMode && !running && userMessages >= LONG_CONVERSATION && (
        <div role="note" data-testid="conversation-long" className="flex items-center justify-center gap-3 border-b border-border bg-muted/50 px-4 py-1.5 text-xs text-muted-foreground">
          <span>{t('conversation.long')}</span>
          <Button variant="outline" size="sm" className="min-h-[36px] shrink-0" onClick={() => setClearOpen(true)}>
            {t('conversation.startNew')}
          </Button>
        </div>
      )}
      {publicMode && retentionDays > 0 && (
        <p role="note" data-testid="public-retention-notice" className="border-b border-border bg-muted/50 px-4 py-2 text-center text-xs text-muted-foreground">
          {t('publicChat.retentionNotice', { days: retentionDays })}
        </p>
      )}
      <div className="scroll-area" ref={listRef}>
        <div className={`mx-auto w-full md:max-w-[760px] ${native ? 'flex min-h-full flex-col' : ''}`} ref={contentRef}>
        {!loaded && (
          <p role="status" className="px-4 py-8 text-center text-muted-foreground">
            {t('app.loading')}
          </p>
        )}
        {loaded && loadError && (
          <div className="px-4 py-8 text-center">
            <p role="alert" className="text-destructive">
              {t('conversation.loadFailed')}
            </p>
            <Button variant="outline" size="lg" className="mt-3" onClick={() => void load()}>
              {t('app.retry')}
            </Button>
          </div>
        )}
        {loaded && !loadError && turns.length === 0 && !live && !pending && (
          native ? <NativeEmpty onAsk={ask} /> : <p className="px-6 py-10 text-center text-sm text-muted-foreground">{t('conversation.empty')}</p>
        )}
        {loaded && !loadError && !(native && turns.length === 0 && !live && !pending && !notice) && (
          <TurnList
            turns={turns}
            live={live}
            hrefFor={hrefFor}
            titleFor={titleFor}
            onOpenDoc={openDoc}
            onReport={api.reportAnswer ? (answer, reason) => api.reportAnswer!(kbId, { answer, reason }) : undefined}
            onPickFollowup={native ? ask : (q) => setPrefill({ text: q, nonce: Date.now() })}
            onReply={setReply}
            footerFor={(turn) => {
              const change = !publicMode && api.turnChanges ? changes.get(turn.id) : undefined;
              const jobs = !publicMode && api.jobs ? jobsByTurn.get(turn.id) : undefined;
              if (!change && !jobs?.length) return null;
              return (
                <>
                  {change && (
                    <TurnChangeBar
                      change={change}
                      disabled={running}
                      onDecide={(action) => decideChanges(change, action)}
                      onOpenDocument={(id) => navigate(paths.document(kbId, id))}
                    />
                  )}
                  {jobs?.map((j) => (
                    <JobCreatedCard key={j.id} kbId={kbId} jobId={j.id} name={j.title} onOpenList={() => setJobsOpen(true)} />
                  ))}
                </>
              );
            }}
          >
            {pending && !running && (
              <ConfirmCard pending={pending} onResolve={(approved) => run({ resume: { pendingId: pending.id, approved } })} />
            )}
            {notice && (
              <p role="status" data-testid="notice" className="rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground">
                {notice}
              </p>
            )}
          </TurnList>
        )}
        </div>
      </div>
      {openTitle && (
        <div className="mx-auto flex w-full items-center px-4 pt-2 md:max-w-[760px]">
          <SimpleTooltip label={t('conversation.openDocumentHint')} side="top">
            <span
              tabIndex={0}
              data-testid="open-document-context"
              className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-muted-foreground"
            >
              <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{t('conversation.openDocument', { title: openTitle })}</span>
            </span>
          </SimpleTooltip>
        </div>
      )}
      <Composer
        reply={reply}
        onCancelReply={() => setReply(null)}
        onSend={(q, ids) => {
          setReply(null);
          void run({
            query: withQuote(q, reply),
            ...(ids.length ? { referencedDocumentIds: ids } : {}),
            // Web spec 086 extension: the agent knows which document is open next to the chat.
            ...(docId && !publicMode ? { activeDocumentId: docId } : {}),
          });
        }}
        onStop={stop}
        running={running}
        disabled={!loaded || loadError || !!pending}
        hint={
          publicMode
            ? `${t('conversation.hint')} ${retentionDays > 0 ? '' : `${t('publicChat.historyHint')} `}${t('publicChat.recaptchaNotice')}`
            : `${t('conversation.hint')} ${t('conversation.mentionHint')}`
        }
        placeholder={native ? t('conversation.nativePlaceholder') : readOnly ? t('conversation.placeholderReadOnly') : undefined}
        prefill={prefill}
        documents={documents}
        leading={
          publicMode ? undefined : ({ mention }) => (
          <NewDocumentSheet
            kbId={kbId}
            canCreate={canCreateDocuments(access?.role)}
            onCreated={() => void reloadDocuments()}
            onAskAgent={(doc) => setPrefill({ text: t('newDocument.created.askAgentText'), nonce: Date.now(), references: [doc] })}
            trigger={
              native
                ? (sheet) => (
                    <OptionsSheet
                      onNewDocument={sheet.open}
                      canCreate={sheet.usable}
                      reason={sheet.reason}
                      onMention={mention}
                      onClear={() => setClearOpen(true)}
                      canClear={!running && turns.length > 0}
                    />
                  )
                : undefined
            }
          />
          )
        }
      />
      {!publicMode && loaded && <Tour id="conversation" after="home" />}
      <Sheet open={clearOpen} onOpenChange={setClearOpen} heading={t('conversation.clearConfirm.title')} description={t('conversation.clearConfirm.body')}>
        <div className="grid grid-cols-2 gap-2 pt-2">
          <Button variant="outline" size="lg" className="px-4" onClick={() => setClearOpen(false)}>
            {t('app.cancel')}
          </Button>
          <Button variant="destructive" size="lg" className="px-4" onClick={() => void clear()} data-testid="clear-confirm">
            {t('conversation.clearConfirm.confirm')}
          </Button>
        </div>
      </Sheet>
      </div>
      {desktop && docsOpen && !docId ? (
        <Documents kbId={kbId} variant="panel" onClose={() => navigate(paths.conversation(kbId))} />
      ) : (
        <SourceSheet
          kbId={kbId}
          docId={docId ?? null}
          onClose={() => navigate(paths.conversation(kbId), { replace: true })}
          onBack={publicMode ? undefined : () => navigate(paths.documents(kbId))}
          canWrite={!publicMode && access?.canWrite === true}
        />
      )}
      </div>
    </main>
  );
}
