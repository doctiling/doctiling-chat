import * as React from 'react';
import { Check, Copy, KeyRound, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Input } from '@doctiling/ui/atoms/input';
import { Sheet } from './Sheet';
import { IconButton } from './IconButton';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type McpTokenCreated, type McpTokensView } from '../lib/api';
import { useChat } from '../lib/chat-context';

export const MCP_NAME_MAX = 80;

function useCopy() {
  const [copied, setCopied] = React.useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500);
    } catch {
      /* the text stays on screen to copy by hand */
    }
  };
  return { copied, copy };
}

/**
 * A base's MCP tokens, managed inside the chat (web spec 045 FR-011 amendment 2026-12-03 b): list,
 * create one for the whole base (read, or read + write) and revoke. The secret is shown once. The server
 * applies the studio's rules (owner only, capability, instance policy, classification).
 */
export function McpTokensSheet({ kbId, open, onOpenChange }: { kbId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const { copied, copy } = useCopy();
  const [view, setView] = React.useState<McpTokensView | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [allowWrite, setAllowWrite] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [created, setCreated] = React.useState<McpTokenCreated | null>(null);

  const errorFor = React.useCallback(
    (e: unknown) => {
      const key = `mcp.errors.${e instanceof ApiError ? e.code : 'unknown'}`;
      return hasKey(language, key) ? t(key) : t('mcp.errors.unknown');
    },
    [language, t],
  );

  const load = React.useCallback(async () => {
    if (!api.mcpTokens) return;
    setError(null);
    try {
      setView(await api.mcpTokens(kbId));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setError(errorFor(e));
    }
  }, [api, kbId, errorFor]);

  React.useEffect(() => {
    if (!open) return;
    setView(null);
    setCreated(null);
    setName('');
    setAllowWrite(false);
    void load();
  }, [open, load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy || !api.createMcpToken) return;
    setBusy(true);
    setError(null);
    try {
      setCreated(await api.createMcpToken(kbId, { name: name.trim(), allowWrite }));
      setName('');
      setAllowWrite(false);
      await load();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setError(errorFor(err));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (tokenId: string) => {
    if (!api.revokeMcpToken) return;
    try {
      await api.revokeMcpToken(kbId, tokenId);
      push({ message: t('mcp.revoked') });
      await load();
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setError(errorFor(err));
    }
  };

  const active = view?.tokens.filter((tk) => !tk.revokedAt) ?? [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('mcp.title')} description={t('mcp.body')}>
      <div className="grid gap-4 pb-2 pt-2" data-testid="mcp-sheet">
        {!view && !error && (
          <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {created && (
          <section className="grid gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3" data-testid="mcp-created">
            <p className="text-sm font-medium">{t('mcp.created.title', { name: created.token.name })}</p>
            <p className="text-xs text-muted-foreground">{t('mcp.created.once')}</p>
            {(
              [
                ['secret', t('mcp.created.secret'), created.secret],
                ['endpoint', t('mcp.endpoint'), created.endpoint],
              ] as const
            ).map(([key, label, value]) => (
              <div key={key} className="grid gap-1">
                <span className="text-xs text-muted-foreground">{label}</span>
                <div className="flex items-center gap-1">
                  <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1.5 text-xs" data-testid={`mcp-created-${key}`}>
                    {value}
                  </code>
                  <IconButton label={copied === key ? t('mcp.copied') : t('mcp.copy')} onClick={() => void copy(key, value)}>
                    {copied === key ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
                  </IconButton>
                </div>
              </div>
            ))}
          </section>
        )}

        {view && (
          <>
            <section className="grid gap-1">
              <span className="text-xs text-muted-foreground">{t('mcp.endpoint')}</span>
              <div className="flex items-center gap-1">
                <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1.5 text-xs" data-testid="mcp-endpoint">
                  {view.endpoint}
                </code>
                <IconButton label={copied === 'url' ? t('mcp.copied') : t('mcp.copy')} onClick={() => void copy('url', view.endpoint)}>
                  {copied === 'url' ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
                </IconButton>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-medium">{t('mcp.list')}</h3>
              {active.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground" data-testid="mcp-empty">
                  {t('mcp.empty')}
                </p>
              ) : (
                <ul className="mt-1 divide-y divide-border" data-testid="mcp-tokens">
                  {active.map((tk) => (
                    <li key={tk.id} className="flex items-center gap-3 py-2">
                      <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{tk.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {tk.tokenPreview} · {tk.scopes.includes('write') ? t('mcp.scope.write') : t('mcp.scope.read')}
                          {tk.documentCount > 0 ? ` · ${t('mcp.someDocuments', { count: tk.documentCount })}` : ''}
                        </span>
                      </span>
                      <IconButton label={t('mcp.revoke', { name: tk.name })} onClick={() => void revoke(tk.id)} data-testid={`mcp-revoke-${tk.id}`}>
                        <Trash2 strokeWidth={1.75} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <form onSubmit={(e) => void create(e)} className="grid gap-3 border-t border-border pt-3" data-testid="mcp-create">
              <h3 className="text-sm font-medium">{t('mcp.new')}</h3>
              <label className="grid gap-1.5 text-sm">
                {t('mcp.name')}
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={MCP_NAME_MAX}
                  placeholder={t('mcp.namePlaceholder')}
                  className="h-11 text-base"
                  data-testid="mcp-name"
                />
              </label>
              <label className="flex min-h-[44px] items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={allowWrite}
                  onChange={(e) => setAllowWrite(e.target.checked)}
                  className="h-5 w-5 accent-[hsl(var(--primary))]"
                  data-testid="mcp-write"
                />
                <span>
                  <span className="block">{t('mcp.allowWrite')}</span>
                  <span className="block text-xs text-muted-foreground">{t('mcp.allowWriteHint')}</span>
                </span>
              </label>
              <Button type="submit" size="lg" disabled={!name.trim() || busy} className="w-full">
                {busy && <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" />}
                {t('mcp.create')}
              </Button>
            </form>
          </>
        )}
      </div>
    </Sheet>
  );
}
