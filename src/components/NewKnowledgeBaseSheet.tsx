import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Sheet } from './Sheet';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { announceKbsChanged } from '../lib/kbs-changed';
import { navigate } from '../lib/router';
import { setPrefs } from '../lib/storage';

/** The server bounds both (doctiling-web `src/lib/chat/kb-settings.ts`); the inputs only stop typing there. */
export const NAME_MAX = 120;
export const SYSTEM_PROMPT_MAX = 8000;

const fieldClass =
  'rounded-lg border border-border bg-background px-3 text-base font-normal text-foreground outline-none focus:border-accent/60';

/**
 * A new base from the chat (web spec 045 FR-011 amendment 2026-12-03): a name and, optionally, the agent's
 * instructions; everything else takes the studio's defaults. Whether the person may, and the plan's limit,
 * are the server's: a 402/403 is shown as it comes.
 */
export function NewKnowledgeBaseSheet({
  open,
  onOpenChange,
  onCreated,
  initialName = '',
}: {
  /** Prefilled name (the home's search that matched nothing). */
  initialName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The list reloads so the new base shows next to the open conversation (desktop sidebar). */
  onCreated?: () => void;
}) {
  const { t, language } = useLanguage();
  const { api, paths } = useChat();
  const [name, setName] = React.useState('');
  const [systemPrompt, setSystemPrompt] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const trimmed = name.trim();

  React.useEffect(() => {
    if (open) {
      setName(initialName.slice(0, NAME_MAX));
      return;
    }
    setName('');
    setSystemPrompt('');
    setError(null);
  }, [open, initialName]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || busy || !api.createKnowledgeBase) return;
    setBusy(true);
    setError(null);
    try {
      const prompt = systemPrompt.trim();
      const kb = await api.createKnowledgeBase({ name: trimmed, ...(prompt ? { systemPrompt: prompt } : {}) });
      setPrefs({ lastKbId: kb.id });
      onOpenChange(false);
      onCreated?.();
      announceKbsChanged();
      navigate(paths.conversation(kb.id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      const key = `kb.create.errors.${err instanceof ApiError ? err.code : 'unknown'}`;
      setError(hasKey(language, key) ? t(key) : t('kb.create.errors.unknown'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('kb.create.title')} description={t('kb.create.body')}>
      <form onSubmit={(e) => void submit(e)} className="grid gap-3 pt-2" data-testid="new-kb-form">
        <label className="grid gap-1.5 text-sm font-medium">
          {t('kb.create.name')}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            autoComplete="off"
            enterKeyHint="next"
            placeholder={t('kb.create.placeholder')}
            className={`min-h-[44px] ${fieldClass}`}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t('kb.create.systemPrompt')}
          <textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            maxLength={SYSTEM_PROMPT_MAX}
            rows={4}
            placeholder={t('kb.create.systemPromptPlaceholder')}
            className={`min-h-[96px] py-2 ${fieldClass}`}
            data-testid="new-kb-system-prompt"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={!trimmed || busy} className="w-full">
          {busy && <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" />}
          {busy ? t('kb.create.creating') : t('kb.create.submit')}
        </Button>
      </form>
    </Sheet>
  );
}
