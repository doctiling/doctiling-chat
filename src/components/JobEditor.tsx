import * as React from 'react';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Input } from '@doctiling/ui/atoms/input';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type ChatJobDetail, type ChatJobPatch, type JobSchedule } from '../lib/api';
import { useChat } from '../lib/chat-context';

type EditableSchedule = Exclude<JobSchedule, { kind: 'cron' }>;
const HOURS = [1, 2, 3, 4, 6, 8, 12, 24] as const;

/** The form's starting schedule: a job saved with a raw cron expression starts from "every day at 08:00". */
export function editableSchedule(s: JobSchedule): { schedule: EditableSchedule; custom: boolean } {
  return s.kind === 'cron' ? { schedule: { kind: 'daily', time: '08:00' }, custom: true } : { schedule: s, custom: false };
}

/** Only what changed travels; the schedule only if it changed (a custom one is replaced only when touched). */
export function jobPatch(before: ChatJobDetail, name: string, prompt: string, schedule: EditableSchedule, scheduleTouched: boolean): ChatJobPatch {
  const patch: ChatJobPatch = {};
  if (name.trim() !== before.name) patch.name = name.trim();
  if (prompt.trim() !== before.prompt) patch.prompt = prompt.trim();
  if (scheduleTouched && JSON.stringify(schedule) !== JSON.stringify(before.schedule)) patch.schedule = schedule;
  return patch;
}

/**
 * QA 2026-12-07 (C9, owner decision): a job is edited from the chat too — its name, its instructions and its schedule.
 * What it may write (its contract) stays a studio decision. The server validates as the studio does.
 */
export function JobEditorSheet({
  kbId,
  jobId,
  onOpenChange,
  onSaved,
}: {
  kbId: string;
  jobId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [detail, setDetail] = React.useState<ChatJobDetail | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [name, setName] = React.useState('');
  const [prompt, setPrompt] = React.useState('');
  const [schedule, setSchedule] = React.useState<EditableSchedule>({ kind: 'daily', time: '08:00' });
  const [custom, setCustom] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDetail(null);
    setFailed(false);
    setError(null);
    setTouched(false);
    if (!jobId || !api.job) return;
    let cancelled = false;
    api
      .job(kbId, jobId)
      .then((d) => {
        if (cancelled) return;
        const start = editableSchedule(d.schedule);
        setDetail(d);
        setName(d.name);
        setPrompt(d.prompt);
        setSchedule(start.schedule);
        setCustom(start.custom);
      })
      .catch((e: unknown) => {
        if (!cancelled && !(e instanceof ApiError && e.status === 401)) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [api, kbId, jobId]);

  const pick = (next: EditableSchedule) => {
    setSchedule(next);
    setTouched(true);
  };
  const patch = detail ? jobPatch(detail, name, prompt, schedule, touched) : {};
  const dirty = Object.keys(patch).length > 0;
  const valid = name.trim().length > 0 && prompt.trim().length > 0;

  const save = async () => {
    if (!detail || !jobId || !api.updateJob || !dirty || !valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.updateJob(kbId, jobId, patch);
      push({ message: t('jobs.editor.saved', { name: name.trim() }) });
      onSaved();
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      const code = e instanceof ApiError ? e.code : 'unknown';
      const key = code === 'job_invalid' ? 'jobs.editor.invalid' : `jobs.errors.${code}`;
      setError(hasKey(language, key) ? t(key) : t('jobs.errors.unknown'));
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-[16px] md:text-sm';
  return (
    <Sheet
      open={!!jobId}
      onOpenChange={(o) => !saving && onOpenChange(o)}
      heading={t('jobs.editor.title')}
      description={detail ? t('jobs.editor.description', { timezone: detail.timezone }) : undefined}
    >
      <div className="grid gap-3 pt-1" data-testid="job-editor">
        {!detail && !failed && (
          <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {t('jobs.editor.loadFailed')}
          </p>
        )}
        {detail && (
          <>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('jobs.editor.name')}</span>
              <Input value={name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} maxLength={120} data-testid="job-editor-name" />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">{t('jobs.editor.prompt')}</span>
              <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} maxLength={8000} className={field} data-testid="job-editor-prompt" />
            </label>
            <fieldset className="grid gap-2 text-sm">
              <legend className="mb-1 font-medium">{t('jobs.editor.schedule')}</legend>
              {custom && !touched && <p className="text-xs text-muted-foreground" data-testid="job-editor-custom">{t('jobs.editor.custom')}</p>}
              <select
                aria-label={t('jobs.editor.schedule')}
                className={field}
                value={schedule.kind}
                data-testid="job-editor-kind"
                onChange={(e) => {
                  const kind = e.target.value as EditableSchedule['kind'];
                  const time = 'time' in schedule ? schedule.time : '08:00';
                  pick(kind === 'daily' ? { kind, time } : kind === 'weekly' ? { kind, weekday: 1, time } : { kind, hours: 6 });
                }}
              >
                {(['daily', 'weekly', 'every_hours'] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(`jobs.editor.kinds.${k}`)}
                  </option>
                ))}
              </select>
              {schedule.kind === 'weekly' && (
                <select
                  aria-label={t('jobs.editor.weekday')}
                  className={field}
                  value={schedule.weekday}
                  data-testid="job-editor-weekday"
                  onChange={(e) => pick({ ...schedule, weekday: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {t(`jobs.weekdays.${d}`)}
                    </option>
                  ))}
                </select>
              )}
              {(schedule.kind === 'daily' || schedule.kind === 'weekly') && (
                <input
                  type="time"
                  aria-label={t('jobs.editor.time')}
                  className={field}
                  value={schedule.time}
                  data-testid="job-editor-time"
                  onChange={(e) => e.target.value && pick({ ...schedule, time: e.target.value })}
                />
              )}
              {schedule.kind === 'every_hours' && (
                <select
                  aria-label={t('jobs.editor.hours')}
                  className={field}
                  value={schedule.hours}
                  data-testid="job-editor-hours"
                  onChange={(e) => pick({ kind: 'every_hours', hours: Number(e.target.value) })}
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              )}
            </fieldset>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button size="lg" className="gap-2" disabled={!dirty || !valid || saving} aria-busy={saving || undefined} onClick={() => void save()} data-testid="job-editor-save">
              {saving ? <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Save strokeWidth={1.75} aria-hidden="true" />}
              {saving ? t('jobs.editor.saving') : t('jobs.editor.save')}
            </Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
