import * as React from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { IconButton } from './IconButton';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type ReportReason } from '../lib/api';

/**
 * Google Play asks that an AI answer can be reported without leaving the app, and the mobile app shows this
 * chat. Two taps: the flag, then what is wrong. Who receives it is the server's decision.
 */
export function ReportAnswer({
  onReport,
  inline = false,
}: {
  onReport: (reason: ReportReason) => Promise<void>;
  /** Mobile app: a small labelled action in the answer's own row; the reasons open in a sheet. */
  inline?: boolean;
}) {
  const { t } = useLanguage();
  const { push } = useToast();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const send = async (reason: ReportReason) => {
    setBusy(true);
    try {
      await onReport(reason);
      setOpen(false);
      push({ message: t('conversation.report.sent') });
    } catch (e) {
      const limited = e instanceof ApiError && e.code === 'rate_limited';
      push({ message: t(limited ? 'conversation.report.limited' : 'conversation.report.failed') });
    } finally {
      setBusy(false);
    }
  };

  const reasons = (['harmful', 'wrong'] as const).map((reason) => (
    <Button key={reason} variant="outline" className="min-h-[44px]" disabled={busy} onClick={() => void send(reason)}>
      {t(`conversation.report.${reason}`)}
    </Button>
  ));

  if (inline) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className="native-meta inline-flex items-center gap-1 text-[11px] font-medium">
          <Flag className="h-3.5 w-3.5" fill="currentColor" strokeWidth={1.75} aria-hidden="true" />
          {t('conversation.report.open')}
        </button>
        <Sheet open={open} onOpenChange={setOpen} heading={t('conversation.report.title')} description={t('conversation.report.hint')}>
          <div className="grid gap-2 pt-2">{reasons}</div>
        </Sheet>
      </>
    );
  }
  if (!open) {
    return (
      <IconButton label={t('conversation.report.open')} onClick={() => setOpen(true)} className="text-muted-foreground">
        <Flag strokeWidth={1.75} />
      </IconButton>
    );
  }
  return (
    <div role="group" aria-label={t('conversation.report.title')} className="flex w-full flex-col gap-2 rounded-lg border border-border bg-background p-3">
      <p className="text-sm font-medium text-foreground">{t('conversation.report.title')}</p>
      <div className="flex flex-wrap gap-2">
        {reasons}
        <Button variant="ghost" className="min-h-[44px]" disabled={busy} onClick={() => setOpen(false)}>
          {t('conversation.report.cancel')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t('conversation.report.hint')}</p>
    </div>
  );
}
