import * as React from 'react';
import { AlertTriangle, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { announceKbsChanged } from '../lib/kbs-changed';
import { navigate } from '../lib/router';
import { getPrefs, setPrefs } from '../lib/storage';

type Props = { kbId: string; kbName: string; open: boolean; onOpenChange: (open: boolean) => void };

/**
 * Web spec 045 FR-011 amendment 2026-12-05: the owner deletes a base from the chat. Two confirmations — the
 * warning (what goes and for how long it can be restored), then the base's name typed — before the request;
 * whether the person may is the server's (403 is shown as it comes).
 */
export function DeleteKnowledgeBaseSheet({ kbId, kbName, open, onOpenChange }: Props) {
  const { t, language } = useLanguage();
  const { api, paths } = useChat();
  const { push } = useToast();
  const [step, setStep] = React.useState<'warn' | 'type'>('warn');
  const [typed, setTyped] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const guard = React.useRef(false);
  const matches = typed.trim() === kbName.trim() && kbName.trim().length > 0;

  React.useEffect(() => {
    if (open) return;
    setStep('warn');
    setTyped('');
    setError(null);
  }, [open]);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matches || guard.current || !api.deleteKnowledgeBase) return;
    guard.current = true;
    setBusy(true);
    setError(null);
    try {
      const { retentionDays } = await api.deleteKnowledgeBase(kbId);
      if (getPrefs().lastKbId === kbId) setPrefs({ lastKbId: undefined });
      onOpenChange(false);
      announceKbsChanged();
      navigate(paths.kbs(), { replace: true });
      push({ message: t('kb.delete.done', { name: kbName, days: retentionDays }) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      const key = `kb.delete.errors.${err instanceof ApiError ? err.code : 'unknown'}`;
      setError(hasKey(language, key) ? t(key) : t('kb.delete.errors.unknown'));
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('kb.delete.title', { name: kbName })} modal={busy}>
      {step === 'warn' ? (
        <div className="grid gap-3 pt-1" data-testid="delete-kb-warning">
          <div role="alert" className="flex gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
            <div className="grid gap-1.5 text-sm">
              <p className="font-medium">{t('kb.delete.warning')}</p>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                <li>{t('kb.delete.consequences.documents')}</li>
                <li>{t('kb.delete.consequences.access')}</li>
                <li>{t('kb.delete.consequences.trash')}</li>
              </ul>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" className="px-4" onClick={() => onOpenChange(false)}>
              {t('app.cancel')}
            </Button>
            <Button variant="destructive" size="lg" className="px-4" onClick={() => setStep('type')} data-testid="delete-kb-continue">
              {t('kb.delete.continue')}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void remove(e)} className="grid gap-3 pt-1" data-testid="delete-kb-form">
          <label className="grid gap-1.5 text-sm font-medium">
            {t('kb.delete.typeName', { name: kbName })}
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={kbName}
              className="min-h-[44px] rounded-lg border border-border bg-background px-3 text-base font-normal text-foreground outline-none focus:border-destructive/60"
              data-testid="delete-kb-name"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="lg" className="px-4" disabled={busy} onClick={() => setStep('warn')}>
              {t('app.back')}
            </Button>
            <Button type="submit" variant="destructive" size="lg" className="px-4" disabled={!matches || busy} aria-busy={busy || undefined} data-testid="delete-kb-confirm">
              {busy ? <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <Trash2 strokeWidth={1.75} aria-hidden="true" />}
              {t('kb.delete.confirm')}
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
