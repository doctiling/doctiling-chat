import * as React from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Copy, CornerUpLeft, FileText, Pause, Play, Volume2 } from 'lucide-react';
import { Markdown } from '../Markdown';
import { ReportAnswer } from '../ReportAnswer';
import { useToast } from '../Toast';
import type { TurnListProps } from '../TurnList';
import { activityLabelKey } from '../ActivityLine';
import { hasKey } from '../../i18n';
import { useLanguage } from '../../i18n/use-language';
import type { Activity, ActivitySource, Turn } from '../../lib/api';
import { linkifyDocCitations } from '../../lib/citations';
import { splitFollowups } from '../../lib/followups';
import { dayLabel, elapsedLabel, previewOf, timeLabel, turnDate } from '../../lib/native-look';
import { quoteOf, splitQuote } from '../../lib/reply';
import { speakableText } from '../../lib/speakable';
import { useSpeech } from '../../lib/speech';
import { splitSources, turnSources, withCitedSources } from '../../lib/turn-sources';

// The conversation as the mobile app's own chat draws it (doctiling-mobile, src/app/chat): the question is a bubble,
// the answer is a page to read — whole width, no frame —, sources fold under it and one row of small actions ends it.

const META = 'native-meta inline-flex items-center gap-1 text-[11px] font-medium';

function useAnswerLinks(hrefFor: (id: string) => string) {
  const { t } = useLanguage();
  return React.useCallback(
    (text: string, sources: ActivitySource[] = []) => {
      const titles = new Map(sources.map((s) => [s.id, s.title]));
      return linkifyDocCitations(text, hrefFor, {
        titleFor: (id) => titles.get(id),
        fallbackLabel: t('conversation.documentLink'),
        blockLabel: (n) => t('conversation.blockLink', { n }),
        rowLabel: (n) => t('conversation.rowLink', { n }),
      });
    },
    [hrefFor, t],
  );
}

function DayLine({ label }: { label: string }) {
  return (
    <div className="my-1 flex items-center gap-2 text-xs font-medium text-muted-foreground" data-testid="day-line">
      <span className="native-hairline flex-1" />
      {label}
      <span className="native-hairline flex-1" />
    </div>
  );
}

function Quote({ text, user = false }: { text: string; user?: boolean }) {
  return (
    <p
      data-testid="turn-quote"
      className={`mb-1 line-clamp-2 border-l-[3px] pl-2 text-sm opacity-85 ${user ? 'border-accent-foreground' : 'border-accent text-muted-foreground'}`}
    >
      {text}
    </p>
  );
}

function CopyAction({ text }: { text: string }) {
  const { t } = useLanguage();
  const { push } = useToast();
  const copy = () =>
    // The clipboard is missing in some web views: say it did not work instead of nothing.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => push({ message: t('conversation.copied') }),
        () => push({ message: t('conversation.copyFailed'), kind: 'error' }),
      );
  return (
    <button type="button" onClick={() => void copy()} className={META}>
      <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {t('conversation.copy')}
    </button>
  );
}

function ListenAction({ id, text }: { id: string; text: string }) {
  const { t } = useLanguage();
  const speech = useSpeech();
  if (!speech.supported || !text.trim()) return null;
  const mine = speech.speakingId === id;
  const Icon = !mine ? Volume2 : speech.paused ? Play : Pause;
  return (
    <button type="button" onClick={() => speech.toggle(id, text)} className={META}>
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {t(!mine ? 'conversation.listen' : speech.paused ? 'conversation.listenResume' : 'conversation.listenPause')}
    </button>
  );
}

function ReplyAction({ onReply }: { onReply: () => void }) {
  const { t } = useLanguage();
  return (
    <button type="button" onClick={onReply} className={META}>
      <CornerUpLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {t('conversation.reply')}
    </button>
  );
}

function SourceCards({ sources, onOpen }: { sources: ActivitySource[]; onOpen: (id: string) => void }) {
  return sources.map((src, i) => (
    <button
      key={src.id}
      type="button"
      onClick={() => onOpen(src.id)}
      className="native-press native-line mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-md bg-muted px-2 py-1.5 text-left"
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground" aria-hidden="true">
        {i + 1}
      </span>
      <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium leading-[18px]">{src.title}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
    </button>
  ));
}

function Sources({ cited, consulted, onOpen }: { cited: ActivitySource[]; consulted: ActivitySource[]; onOpen: (id: string) => void }) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="native-line-top mt-1 pt-1" data-testid="turn-sources">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[36px] w-full items-center gap-1.5 text-left text-sm font-semibold text-muted-foreground"
      >
        <FileText className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex-1">{open ? t('conversation.sourcesHide') : t('conversation.sourcesShow', { count: cited.length })}</span>
        <Chevron className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
      {open && <SourceCards sources={cited} onOpen={onOpen} />}
      {open && consulted.length > 0 && (
        <>
          <p className="pt-2 text-xs font-medium text-muted-foreground">{t('conversation.consulted', { count: consulted.length })}</p>
          <SourceCards sources={consulted} onOpen={onOpen} />
        </>
      )}
    </div>
  );
}

type TurnProps = Pick<TurnListProps, 'hrefFor' | 'onOpenDoc' | 'onPickFollowup' | 'titleFor' | 'onReport' | 'onReply'> & {
  turn: Turn;
  footer?: React.ReactNode;
};

function Time({ turn }: { turn: Turn }) {
  const { language } = useLanguage();
  const date = turnDate(turn);
  return date ? <span className="text-[11px] font-medium opacity-70">{timeLabel(date, language)}</span> : null;
}

function UserTurn({ turn, onReply }: TurnProps) {
  const { t } = useLanguage();
  const { quote, text } = React.useMemo(() => splitQuote(turn.content), [turn.content]);
  return (
    <article
      className="flex max-w-[85%] flex-col gap-1 self-end rounded-lg rounded-br-[2px] bg-accent px-3 py-2.5 text-accent-foreground"
      data-testid="turn"
      data-role="user"
    >
      {quote && <Quote text={quote} user />}
      <p className="native-text whitespace-pre-wrap break-words text-base">{text}</p>
      {!!turn.references?.length && (
        <ul className="mt-1 flex flex-wrap gap-1" data-testid="turn-refs" aria-label={t('mentions.references')}>
          {turn.references.map((r) => (
            <li key={r.id} className="max-w-[220px] truncate rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              @{r.title}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {onReply && <ReplyAction onReply={() => onReply({ role: 'user', text: quoteOf(text) })} />}
        <Time turn={turn} />
      </div>
    </article>
  );
}

function AgentTurn({ turn, hrefFor, onOpenDoc, onPickFollowup, footer, titleFor, onReport, onReply }: TurnProps) {
  const { t } = useLanguage();
  const linkify = useAnswerLinks(hrefFor);
  const [whole, setWhole] = React.useState(false);
  const { text, followups } = React.useMemo(() => splitFollowups(turn.content), [turn.content]);
  const sources = React.useMemo(() => withCitedSources(text, turnSources(turn.activity), titleFor), [text, turn.activity, titleFor]);
  const { cited, consulted } = React.useMemo(() => splitSources(text, sources), [text, sources]);
  const { preview, truncated } = React.useMemo(() => previewOf(text), [text]);
  const rendered = React.useMemo(() => linkify(truncated && !whole ? preview : text, sources), [linkify, truncated, whole, preview, text, sources]);
  const speakable = React.useMemo(() => speakableText(text), [text]);
  const answered = text.trim() !== '';
  return (
    <article className="flex w-full flex-col gap-1 py-2.5" data-testid="turn" data-role="agent">
      {answered ? (
        <Markdown markdown={rendered} onInternalLink={onOpenDoc} references className="native-text" />
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="turn-no-answer">
          {t('conversation.noAnswer')}
        </p>
      )}
      {truncated && (
        <button type="button" onClick={() => setWhole((w) => !w)} className="min-h-[36px] self-start text-sm font-semibold text-accent" aria-expanded={whole}>
          {t(whole ? 'conversation.less' : 'conversation.more')}
        </button>
      )}
      {turn.interrupted && (
        <p role="status" className="border-l-[3px] border-destructive pl-2 text-sm font-medium">
          {t('conversation.interrupted')}
        </p>
      )}
      {cited.length > 0 && <Sources cited={cited} consulted={consulted} onOpen={(id) => onOpenDoc(hrefFor(id))} />}
      {footer}
      {onPickFollowup && followups.length > 0 && (
        <div className="mt-2 flex flex-col gap-1" data-testid="followups">
          {followups.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onPickFollowup(q)}
              className="native-press native-line min-h-[44px] rounded-md bg-muted px-2 py-1.5 text-left text-sm"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
        {answered && onReply && <ReplyAction onReply={() => onReply({ role: 'agent', text: quoteOf(text) })} />}
        {answered && <CopyAction text={text} />}
        <ListenAction id={turn.id} text={speakable} />
        {answered && onReport && <ReportAnswer inline onReport={(reason) => onReport(text, reason)} />}
        <Time turn={turn} />
      </div>
    </article>
  );
}

const ELAPSED_AFTER_MS = 5_000;
const LONG_WAIT_MS = 25_000;

/** Stays under the answer until the turn ends: text that stopped growing is not a finished turn. */
function WorkingRow({ step }: { step: Activity | undefined }) {
  const { t, language } = useLanguage();
  const [since] = React.useState(() => Date.now());
  const [now, setNow] = React.useState(since);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, now - since);
  const key = step && activityLabelKey(step.labelKey);
  const label = !key ? t('conversation.thinking') : hasKey(language, key) || hasKey('en', key) ? t(key) : t('conversation.working');
  return (
    <div className="flex max-w-[88%] flex-col gap-1 self-start rounded-2xl border border-border bg-card p-4 text-sm" data-testid="working-row">
      <div className="flex items-center gap-2">
        <span className="native-spinner shrink-0 text-accent" aria-hidden="true" />
        <span className="font-medium" aria-live="polite">
          {label}
          {step?.target ? ` · ${step.target}` : ''}
        </span>
        {elapsed >= ELAPSED_AFTER_MS && <span className="tabular-nums text-muted-foreground">{elapsedLabel(elapsed)}</span>}
      </div>
      {elapsed >= LONG_WAIT_MS && <p className="text-muted-foreground">{t('conversation.workingLong')}</p>}
    </div>
  );
}

export function NativeTurnList({ turns, live, children, footerFor, onPickFollowup, ...rest }: TurnListProps) {
  const { t, language } = useLanguage();
  const linkify = useAnswerLinks(rest.hrefFor);
  const liveText = React.useMemo(() => (live ? linkify(splitFollowups(live.text).text) : ''), [live, linkify]);
  let lastDay = '';
  return (
    <div className="flex flex-col gap-2 p-4">
      {turns.map((turn, i) => {
        // A turn just sent has no time yet: it belongs to the day of the one before it.
        const date = turnDate(turn);
        const day = date?.toDateString() ?? lastDay;
        const starts = date !== null && day !== lastDay;
        lastDay = day;
        const props: TurnProps = {
          ...rest,
          turn,
          footer: footerFor?.(turn),
          onPickFollowup: !live && i === turns.length - 1 ? onPickFollowup : undefined,
        };
        return (
          <React.Fragment key={turn.id}>
            {starts && <DayLine label={dayLabel(date, t('conversation.today'), language)} />}
            {turn.role === 'user' ? <UserTurn {...props} /> : <AgentTurn {...props} />}
          </React.Fragment>
        );
      })}
      {live && (
        <>
          {liveText && (
            <div className="py-2.5" data-testid="turn-live" data-role="agent">
              <Markdown markdown={liveText} onInternalLink={rest.onOpenDoc} references className="native-text" />
            </div>
          )}
          <WorkingRow step={live.activity[live.activity.length - 1]} />
        </>
      )}
      {children}
    </div>
  );
}
