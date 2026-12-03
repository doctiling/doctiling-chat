import * as React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Sheet } from './Sheet';
import { useLanguage } from '../i18n/use-language';
import { useChat } from '../lib/chat-context';
import { setPrefs } from '../lib/storage';

/** The studio's create dialog validates its own; this only bounds what the URL carries. */
const NAME_MAX = 120;

/** `/kb?new=<name>`: the studio home opens its create dialog with the name typed in (nothing is created yet). */
export function newKnowledgeBaseHref(studioHref: string, name: string): string {
  const sep = studioHref.includes('?') ? '&' : '?';
  return `${studioHref}${sep}new=${encodeURIComponent(name.trim().slice(0, NAME_MAX))}`;
}

/**
 * Creating a base is the studio's (settings, tools, templates, and whether the person may):
 * the chat asks for the name and hands it over, so the person lands in the studio's dialog.
 */
export function NewKnowledgeBaseSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();
  const { studioHref } = useChat();
  const [name, setName] = React.useState('');
  const trimmed = name.trim();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    // The studio landing sends a phone back to the chat unless the person chose the studio (spec 057).
    setPrefs({ entry: 'studio' });
    window.location.assign(newKnowledgeBaseHref(studioHref, trimmed));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('kb.create.title')} description={t('kb.create.body')}>
      <form onSubmit={submit} className="grid gap-3 pt-2" data-testid="new-kb-form">
        <label className="grid gap-1.5 text-sm font-medium">
          {t('kb.create.name')}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={NAME_MAX}
            autoComplete="off"
            enterKeyHint="go"
            placeholder={t('kb.create.placeholder')}
            className="min-h-[44px] rounded-lg border border-border bg-background px-3 text-base font-normal text-foreground outline-none focus:border-accent/60"
          />
        </label>
        <Button type="submit" size="lg" disabled={!trimmed} className="w-full">
          {t('kb.create.submit')}
          <ArrowUpRight strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </form>
    </Sheet>
  );
}
