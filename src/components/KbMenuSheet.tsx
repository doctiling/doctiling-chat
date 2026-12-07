import * as React from 'react';
import { BookOpenText, CalendarClock, ChevronRight, KeyRound, Loader2, MessageCircle, MessagesSquare, ScrollText, Trash2 } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type SessionAccess } from '../lib/api';
import { useChat } from '../lib/chat-context';
import { navigate } from '../lib/router';
import { SYSTEM_PROMPT_MAX } from './NewKnowledgeBaseSheet';
import { McpTokensSheet } from './McpTokensSheet';
import { ChatSettingsSheet } from './ChatSettingsSheet';
import { DeleteKnowledgeBaseSheet } from './DeleteKnowledgeBaseSheet';
import { JobsSheet } from './Jobs';

type Props = {
  kbId: string;
  /** What the server decided about the person on this base; null until the session loads. */
  role: SessionAccess['role'] | undefined;
  links: { wiki?: string; publicChat?: string };
  /** The base's name: the owner types it to confirm a deletion. */
  kbName?: string;
};

type ItemProps = { icon: React.ElementType; label: string; hint?: string; onSelect: () => void; testId: string; danger?: boolean };

function MenuItem({ icon: Icon, label, hint, onSelect, testId, danger = false }: ItemProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        data-testid={testId}
        className="flex min-h-[52px] w-full items-center gap-3 px-1 py-2 text-left hover:bg-muted active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Icon className={`h-5 w-5 shrink-0 ${danger ? 'text-destructive' : 'text-muted-foreground'}`} strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className={`block font-medium ${danger ? 'text-destructive' : ''}`}>{label}</span>
          {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}

/**
 * The ⋮ of a base's conversation: what the base has published, and — for whoever manages it — its agent's
 * instructions, its MCP tokens (owner) and its chat settings, all edited here: the chat is its own system and
 * never sends people to the studio and back (owner 2026-12-03; only Settings' "Go to studio" leaves it).
 * Showing the manager items is a view choice; the server still refuses anyone else (403).
 */
export function KbMenuSheet({ open, onOpenChange, kbId, role, links, kbName }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLanguage();
  const { api, paths } = useChat();
  const [editing, setEditing] = React.useState<null | 'prompt' | 'mcp' | 'chat' | 'delete' | 'jobs'>(null);
  const setPanel = (panel: 'prompt' | 'mcp' | 'chat' | 'delete' | 'jobs') => (o: boolean) => setEditing(o ? panel : null);
  const manages = role === 'owner' || role === 'admin';
  // Owner 2026-12-03: published pages open inside the chat (another window strands the installed app).
  const openPublished = (kind: 'wiki' | 'chat') => navigate(paths.published(kbId, kind));
  const then = (fn: () => void) => () => {
    onOpenChange(false);
    fn();
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} heading={t('kb.menu.title')}>
        <ul className="divide-y divide-border pb-2" data-testid="kb-menu">
          {links.wiki && <MenuItem icon={BookOpenText} label={t('kb.menu.wiki')} testId="open-wiki" onSelect={then(() => openPublished('wiki'))} />}
          {links.publicChat && (
            <MenuItem icon={MessageCircle} label={t('kb.menu.publicChat')} testId="open-public-chat" onSelect={then(() => openPublished('chat'))} />
          )}
          {manages && api.systemPrompt && (
            <MenuItem icon={ScrollText} label={t('kb.menu.systemPrompt')} testId="menu-system-prompt" onSelect={then(() => setEditing('prompt'))} />
          )}
          {role === 'owner' && api.mcpTokens && (
            <MenuItem icon={KeyRound} label={t('kb.menu.mcp')} hint={t('kb.menu.mcpHint')} testId="menu-mcp" onSelect={then(() => setEditing('mcp'))} />
          )}
          {/* Web spec 045 FR-011 amendment 2026-12-06 d: everyone sees the entry; the list says who manages it. */}
          {api.jobs && (
            <MenuItem icon={CalendarClock} label={t('kb.menu.jobs')} hint={t('kb.menu.jobsHint')} testId="menu-jobs" onSelect={then(() => setEditing('jobs'))} />
          )}
          {manages && api.chatSettings && (
            <MenuItem
              icon={MessagesSquare}
              label={t('kb.menu.chatSettings')}
              hint={t('kb.menu.chatSettingsHint')}
              testId="menu-chat-settings"
              onSelect={then(() => setEditing('chat'))}
            />
          )}
          {/* Spec 045 FR-011 amendment 2026-12-05: only the owner; the server still decides (403). */}
          {role === 'owner' && kbName && api.deleteKnowledgeBase && (
            <MenuItem
              icon={Trash2}
              label={t('kb.menu.delete')}
              hint={t('kb.menu.deleteHint')}
              testId="menu-delete-kb"
              danger
              onSelect={then(() => setEditing('delete'))}
            />
          )}
        </ul>
      </Sheet>
      <SystemPromptSheet kbId={kbId} open={editing === 'prompt'} onOpenChange={setPanel('prompt')} />
      <McpTokensSheet kbId={kbId} open={editing === 'mcp'} onOpenChange={setPanel('mcp')} />
      <ChatSettingsSheet kbId={kbId} open={editing === 'chat'} onOpenChange={setPanel('chat')} />
      <JobsSheet kbId={kbId} open={editing === 'jobs'} onOpenChange={setPanel('jobs')} />
      {kbName && <DeleteKnowledgeBaseSheet kbId={kbId} kbName={kbName} open={editing === 'delete'} onOpenChange={setPanel('delete')} />}
    </>
  );
}

function SystemPromptSheet({ kbId, open, onOpenChange }: { kbId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [value, setValue] = React.useState<string | null>(null);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const errorFor = React.useCallback(
    (e: unknown) => {
      const key = `systemPrompt.errors.${e instanceof ApiError ? e.code : 'unknown'}`;
      return hasKey(language, key) ? t(key) : t('systemPrompt.errors.unknown');
    },
    [language, t],
  );

  React.useEffect(() => {
    if (!open || !api.systemPrompt) return;
    let cancelled = false;
    setValue(null);
    setError(null);
    setLoadFailed(false);
    api.systemPrompt(kbId).then(
      (text) => !cancelled && setValue(text),
      (e) => {
        if (cancelled) return;
        setLoadFailed(true);
        if (e instanceof ApiError && e.status === 403) setError(errorFor(e));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, api, kbId, errorFor]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (value === null || !value.trim() || saving || !api.setSystemPrompt) return;
    setSaving(true);
    setError(null);
    try {
      await api.setSystemPrompt(kbId, value);
      onOpenChange(false);
      push({ message: t('systemPrompt.saved') });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setError(errorFor(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('systemPrompt.title')} description={t('systemPrompt.body')}>
      <form onSubmit={(e) => void save(e)} className="grid gap-3 pt-2" data-testid="system-prompt-form">
        {value === null && !loadFailed && (
          <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {loadFailed && !error && (
          <p role="alert" className="text-sm text-destructive">
            {t('systemPrompt.loadFailed')}
          </p>
        )}
        {value !== null && (
          <label className="grid gap-1.5 text-sm font-medium">
            {t('systemPrompt.label')}
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={SYSTEM_PROMPT_MAX}
              rows={10}
              className="min-h-[200px] rounded-lg border border-border bg-background px-3 py-2 text-base font-normal text-foreground outline-none focus:border-accent/60"
              data-testid="system-prompt-input"
            />
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {value !== null && (
          <Button type="submit" size="lg" disabled={!value.trim() || saving} className="w-full">
            {saving && <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" />}
            {saving ? t('systemPrompt.saving') : t('systemPrompt.save')}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
