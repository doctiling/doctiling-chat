import * as React from 'react';
import { CalendarClock, Loader2 } from 'lucide-react';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type ChatJob, type ChatJobs } from '../lib/api';
import { useChat } from '../lib/chat-context';

/**
 * Web spec 045 FR-011 amendment 2026-12-06 d: the scheduled jobs of a base, in the chat as in the studio's automations
 * panel. The agent proposes a job paused; an owner or admin activates it — here, under the agent's answer, or in this
 * list. The server applies the studio's rule and validation; the chat only shows what it may do.
 */
export function useKbJobs(kbId: string, enabled = true) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [data, setData] = React.useState<ChatJobs | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const guard = React.useRef(false);

  const reload = React.useCallback(async () => {
    if (!api.jobs) return;
    try {
      setData(await api.jobs(kbId));
      setFailed(false);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setFailed(true);
    }
  }, [api, kbId]);

  React.useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  const setStatus = async (job: Pick<ChatJob, 'id' | 'name'>, status: 'active' | 'paused') => {
    if (!api.setJobStatus || guard.current) return;
    guard.current = true;
    setBusy(job.id);
    try {
      await api.setJobStatus(kbId, job.id, status);
      push({ message: t(status === 'active' ? 'jobs.activated' : 'jobs.paused', { name: job.name }) });
      await reload();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        const key = `jobs.errors.${e instanceof ApiError ? e.code : 'unknown'}`;
        push({ message: hasKey(language, key) ? t(key) : t('jobs.errors.unknown'), kind: 'error', duration: 8000 });
      }
    } finally {
      guard.current = false;
      setBusy(null);
    }
  };

  return { data, failed, busy, reload, setStatus, available: !!api.jobs };
}

function nextRun(iso: string | null, language: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleString(language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function StatusBadge({ job }: { job: ChatJob }) {
  const { t } = useLanguage();
  const key = job.status === 'active' ? 'active' : job.status === 'suspended' ? 'suspended' : job.pendingActivation ? 'pending' : 'paused';
  const tone =
    key === 'active' ? 'bg-primary/15 text-primary' : key === 'suspended' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground';
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{t(`jobs.status.${key}`)}</span>;
}

/** Activate a paused job, pause an active one; a suspended job is fixed in the studio. */
function JobAction({ job, busy, onSet }: { job: ChatJob; busy: boolean; onSet: (status: 'active' | 'paused') => void }) {
  const { t } = useLanguage();
  if (job.status === 'suspended') return <span className="text-xs text-muted-foreground">{t('jobs.fixInStudio')}</span>;
  const activate = job.status !== 'active';
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy || undefined}
      onClick={() => onSet(activate ? 'active' : 'paused')}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium disabled:opacity-60 ${
        activate ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-muted text-foreground hover:bg-muted/80'
      }`}
      data-testid={activate ? 'job-activate' : 'job-pause'}
    >
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />}
      {t(activate ? 'jobs.activate' : 'jobs.pause')}
    </button>
  );
}

export function JobsSheet({ kbId, open, onOpenChange }: { kbId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, language } = useLanguage();
  const { data, failed, busy, setStatus } = useKbJobs(kbId, open);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('jobs.title')} description={t('jobs.description')}>
      <div data-testid="jobs-sheet">
        {!data && !failed && (
          <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {failed && (
          <p role="alert" className="py-4 text-sm text-destructive">
            {t('jobs.loadFailed')}
          </p>
        )}
        {data && !data.canManage && (
          <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground" data-testid="jobs-not-manager">
            {t('jobs.notManager')}
          </p>
        )}
        {data && data.canManage && data.jobs.length === 0 && (
          <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground" data-testid="jobs-empty">
            {t('jobs.empty')}
          </p>
        )}
        {data && data.canManage && data.jobs.length > 0 && (
          <ul className="divide-y divide-border">
            {data.jobs.map((job) => {
              const next = job.status === 'active' ? nextRun(job.nextRunAt, language) : null;
              return (
                <li key={job.id} className="py-3" data-testid="job-row">
                  <div className="flex items-start gap-2">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 truncate text-sm font-medium">{job.name}</p>
                        <StatusBadge job={job} />
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        <span className="font-mono">{job.cron}</span> · {job.timezone}
                        {next ? ` · ${t('jobs.next', { when: next })}` : ''}
                      </p>
                    </div>
                    <JobAction job={job} busy={busy === job.id} onSet={(s) => void setStatus(job, s)} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Under the agent's answer: the job it just proposed, with its state and the way to activate it. */
export function JobCreatedCard({ kbId, jobId, name, onOpenList }: { kbId: string; jobId: string; name: string; onOpenList: () => void }) {
  const { t } = useLanguage();
  const { data, busy, setStatus, available } = useKbJobs(kbId);
  if (!available) return null;
  const job = data?.jobs.find((j) => j.id === jobId);
  return (
    <div className="mt-2 rounded-xl border border-border bg-card p-3 text-sm" data-testid="job-created-card">
      <div className="flex items-start gap-2">
        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 truncate font-medium">{job?.name ?? name}</p>
            {job && <StatusBadge job={job} />}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {data && !data.canManage ? t('jobs.notManagerShort') : job?.status === 'active' ? t('jobs.runsOnSchedule') : t('jobs.createdPaused')}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onOpenList} className="inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10" data-testid="job-open-list">
          {t('jobs.seeAll')}
        </button>
        {job && data?.canManage && <JobAction job={job} busy={busy === job.id} onSet={(s) => void setStatus(job, s)} />}
      </div>
    </div>
  );
}
