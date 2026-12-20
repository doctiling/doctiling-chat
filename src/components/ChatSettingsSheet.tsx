import * as React from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { Input } from '@doctiling/ui/atoms/input';
import { Sheet } from './Sheet';
import { IconButton } from './IconButton';
import { useToast } from './Toast';
import { hasKey } from '../i18n';
import { useLanguage } from '../i18n/use-language';
import { ApiError, type ChatConfig, type ChatRule, type ChatRuleMatch, type ChatSettingsView } from '../lib/api';
import { useChat } from '../lib/chat-context';

/** Same bounds as doctiling-web's chat config schema (nb/90); the server still validates. */
export const CHAT_PROMPT_MAX = 4000;
export const CHAT_TOOLS_MAX = 50;
export const CHAT_RULES_MAX = 30;
/** Web spec 094: the most days a base may keep an idle conversation. */
export const SESSION_RETENTION_MAX = 90;

type Side = 'input' | 'output';
type Kind = ChatRuleMatch['kind'];
const ACTIONS: Record<Side, string[]> = { input: ['block', 'mask', 'log'], output: ['block', 'redact', 'log'] };
const KINDS: Kind[] = ['terms', 'pii', 'injection', 'regex'];
const PII = ['email', 'phone', 'card', 'national_id'] as const;

const field = 'rounded-lg border border-border bg-background px-3 py-2 text-base font-normal text-foreground outline-none focus:border-accent/60';
const check = 'h-5 w-5 shrink-0 accent-[hsl(var(--primary))]';

function describe(match: ChatRuleMatch, t: (k: string, v?: Record<string, string | number>) => string): string {
  switch (match.kind) {
    case 'terms':
      return t('chatSettings.rules.kind.terms') + ': ' + match.terms.join(', ');
    case 'pii':
      return t('chatSettings.rules.kind.pii') + ': ' + match.types.map((p) => t(`chatSettings.rules.pii.${p}`)).join(', ');
    case 'regex':
      return t('chatSettings.rules.kind.regex') + ': ' + match.pattern;
    default:
      return t('chatSettings.rules.kind.injection');
  }
}

/**
 * A base's chat settings, edited inside the chat (web spec 045 FR-011 amendment 2026-12-03 b): the chat's
 * instructions, default skill, tools, input length, citation audit and guardrail rules. The server applies
 * the studio's validation (managers only, strict schema, known tools, valid patterns).
 */
export function ChatSettingsSheet({ kbId, open, onOpenChange }: { kbId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t, language } = useLanguage();
  const { api } = useChat();
  const { push } = useToast();
  const [view, setView] = React.useState<ChatSettingsView | null>(null);
  const [config, setConfig] = React.useState<ChatConfig | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [draft, setDraft] = React.useState<{ side: Side; kind: Kind; text: string; pii: string[]; action: string; message: string }>({
    side: 'input',
    kind: 'terms',
    text: '',
    pii: [],
    action: 'block',
    message: '',
  });

  const errorFor = React.useCallback(
    (e: unknown) => {
      const key = `chatSettings.errors.${e instanceof ApiError ? e.code : 'unknown'}`;
      return hasKey(language, key) ? t(key) : t('chatSettings.errors.unknown');
    },
    [language, t],
  );

  React.useEffect(() => {
    if (!open || !api.chatSettings) return;
    let cancelled = false;
    setView(null);
    setConfig(null);
    setError(null);
    api.chatSettings(kbId).then(
      (v) => {
        if (cancelled) return;
        setView(v);
        setConfig(v.config);
      },
      (e) => !cancelled && !(e instanceof ApiError && e.status === 401) && setError(errorFor(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [open, api, kbId, errorFor]);

  const patch = (fn: (c: ChatConfig) => ChatConfig) => setConfig((c) => (c ? fn(c) : c));
  const allRules = config ? config.input.rules.length + config.output.rules.length : 0;

  const draftMatch = (): ChatRuleMatch | null => {
    const text = draft.text.trim();
    if (draft.kind === 'injection') return { kind: 'injection' };
    if (draft.kind === 'pii') return draft.pii.length ? { kind: 'pii', types: draft.pii as Array<(typeof PII)[number]> } : null;
    if (!text) return null;
    if (draft.kind === 'regex') return { kind: 'regex', pattern: text };
    const terms = text.split(',').map((s) => s.trim()).filter(Boolean);
    return terms.length ? { kind: 'terms', terms } : null;
  };

  const addRule = () => {
    const match = draftMatch();
    if (!match || !config || allRules >= CHAT_RULES_MAX) return;
    const rule: ChatRule = { id: `r${Date.now().toString(36)}`, match, action: draft.action, ...(draft.message.trim() ? { message: draft.message.trim() } : {}) };
    patch((c) => ({ ...c, [draft.side]: { ...c[draft.side], rules: [...c[draft.side].rules, rule] } }));
    setDraft((d) => ({ ...d, text: '', pii: [], message: '' }));
  };

  const removeRule = (side: Side, id: string) => patch((c) => ({ ...c, [side]: { ...c[side], rules: c[side].rules.filter((r) => r.id !== id) } }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || saving || !api.setChatSettings) return;
    setSaving(true);
    setError(null);
    try {
      // Web spec 106: the chat has no prompt of its own any more (the base prompt is in the base menu); the visitors'
      // instructions are trimmed like any free text. An older server's config goes back as it came.
      await api.setChatSettings(
        kbId,
        'visitorPrompt' in config ? { ...config, visitorPrompt: config.visitorPrompt?.trim() ? config.visitorPrompt.trim() : null } : config,
      );
      onOpenChange(false);
      push({ message: t('chatSettings.saved') });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) setError(errorFor(err));
    } finally {
      setSaving(false);
    }
  };

  const limited = config?.toolIds !== null && config?.toolIds !== undefined;
  // A tool or skill switched off in the base's Tools tab cannot be offered by its chat: it is not listed here.
  const usableTools = view?.tools.filter((x) => !x.disabledInBase) ?? [];
  const offTools = (view?.tools.length ?? 0) - usableTools.length;
  const usableSkills = view?.skills.filter((x) => !x.disabledInBase) ?? [];
  const selected = new Set(config?.toolIds ?? []);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} heading={t('chatSettings.title')} description={t('chatSettings.body')}>
      <form onSubmit={(e) => void save(e)} className="grid gap-5 pb-2 pt-2" data-testid="chat-settings-form">
        {!config && !error && (
          <div role="status" aria-label={t('app.loading')} className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
        {config && view && (
          <>
            {'visitorPrompt' in config && (
              <label className="grid gap-1.5 text-sm font-medium">
                {t('chatSettings.visitorPrompt')}
                <span className="text-xs font-normal text-muted-foreground">{t('chatSettings.visitorPromptHint')}</span>
                <textarea
                  value={config.visitorPrompt ?? ''}
                  onChange={(e) => patch((c) => ({ ...c, visitorPrompt: e.target.value }))}
                  maxLength={CHAT_PROMPT_MAX}
                  rows={4}
                  className={`min-h-[100px] ${field}`}
                  data-testid="chat-settings-visitor-prompt"
                />
              </label>
            )}

            {usableSkills.length > 0 && (
              <label className="grid gap-1.5 text-sm font-medium">
                {t('chatSettings.defaultSkill')}
                <select
                  value={config.defaultSkillId ?? ''}
                  onChange={(e) => patch((c) => ({ ...c, defaultSkillId: e.target.value || null }))}
                  className={`h-11 ${field}`}
                  data-testid="chat-settings-skill"
                >
                  <option value="">{t('chatSettings.noSkill')}</option>
                  {usableSkills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.displayName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Owner 2026-12-03: coherent with the base's Tools tab — only the custom tools switched on there. */}
            <section className="grid gap-2" data-testid="chat-settings-tools-section">
              <h3 className="text-sm font-medium">{t('chatSettings.tools.title')}</h3>
              {usableTools.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground" data-testid="chat-settings-no-tools">
                  {view.tools.length === 0 ? t('chatSettings.tools.none') : t('chatSettings.tools.noneOn', { count: view.tools.length })}
                </p>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">{t('chatSettings.tools.help')}</p>
                  <label className="flex min-h-[44px] items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={limited}
                      onChange={(e) => patch((c) => ({ ...c, toolIds: e.target.checked ? [] : null }))}
                      className={check}
                      data-testid="chat-settings-limit-tools"
                    />
                    <span>
                      <span className="block font-medium">{t('chatSettings.limitTools')}</span>
                      <span className="block text-xs text-muted-foreground">
                        {limited ? t('chatSettings.toolsCount', { selected: selected.size, max: CHAT_TOOLS_MAX }) : t('chatSettings.toolsAll')}
                      </span>
                    </span>
                  </label>
                  {limited && (
                    <ul className="grid gap-1 pl-1" data-testid="chat-settings-tools">
                      {usableTools.map((tool) => (
                        <li key={tool.id}>
                          <label className="flex min-h-[44px] items-center gap-3 text-sm">
                            <input
                              type="checkbox"
                              disabled={!selected.has(tool.id) && selected.size >= CHAT_TOOLS_MAX}
                              checked={selected.has(tool.id)}
                              onChange={(e) =>
                                patch((c) => ({
                                  ...c,
                                  toolIds: e.target.checked ? [...(c.toolIds ?? []), tool.id] : (c.toolIds ?? []).filter((id) => id !== tool.id),
                                }))
                              }
                              className={check}
                            />
                            <span className="min-w-0">
                              <span className="block">{tool.displayName}</span>
                              {tool.description && <span className="block truncate text-xs text-muted-foreground">{tool.description}</span>}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  {offTools > 0 && <p className="text-xs text-muted-foreground" data-testid="chat-settings-tools-off">{t('chatSettings.tools.offCount', { count: offTools })}</p>}
                </>
              )}
            </section>

            <label className="grid gap-1.5 text-sm font-medium">
              {t('chatSettings.maxLength')}
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={20000}
                value={config.input.maxLength ?? ''}
                placeholder={t('chatSettings.noLimit')}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  patch((c) => ({ ...c, input: { ...c.input, maxLength: Number.isFinite(n) && n > 0 ? Math.min(n, 20000) : null } }));
                }}
                className="h-11 text-base"
                data-testid="chat-settings-max-length"
              />
            </label>

            {'sessionRetentionDays' in config && (
              <label className="grid gap-1.5 text-sm font-medium">
                {t('chatSettings.retention')}
                <span className="text-xs font-normal text-muted-foreground">{t('chatSettings.retentionHint', { max: SESSION_RETENTION_MAX })}</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={SESSION_RETENTION_MAX}
                  value={config.sessionRetentionDays ?? ''}
                  placeholder={t('chatSettings.retentionDefault')}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    patch((c) => ({ ...c, sessionRetentionDays: Number.isFinite(n) && n > 0 ? Math.min(n, SESSION_RETENTION_MAX) : null }));
                  }}
                  className="h-11 text-base"
                  data-testid="chat-settings-retention"
                />
              </label>
            )}

            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={config.output.auditMissingCitations}
                onChange={(e) => patch((c) => ({ ...c, output: { ...c.output, auditMissingCitations: e.target.checked } }))}
                className={check}
                data-testid="chat-settings-citations"
              />
              <span>
                <span className="block font-medium">{t('chatSettings.citations')}</span>
                <span className="block text-xs text-muted-foreground">{t('chatSettings.citationsHint')}</span>
              </span>
            </label>

            <section className="grid gap-2" data-testid="chat-settings-rules">
              <h3 className="text-sm font-medium">{t('chatSettings.rules.title')}</h3>
              {allRules === 0 && <p className="text-sm text-muted-foreground">{t('chatSettings.rules.empty')}</p>}
              <ul className="divide-y divide-border">
                {(['input', 'output'] as const).flatMap((side) =>
                  config[side].rules.map((rule) => (
                    <li key={`${side}-${rule.id}`} className="flex items-center gap-2 py-1.5">
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate">{describe(rule.match, t)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t(`chatSettings.rules.side.${side}`)} · {t(`chatSettings.rules.action.${rule.action}`)}
                        </span>
                      </span>
                      <IconButton label={t('chatSettings.rules.remove')} onClick={() => removeRule(side, rule.id)}>
                        <Trash2 strokeWidth={1.75} />
                      </IconButton>
                    </li>
                  )),
                )}
              </ul>

              <div className="grid gap-2 rounded-lg border border-border p-3" data-testid="chat-settings-new-rule">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label={t('chatSettings.rules.sideLabel')}
                    value={draft.side}
                    onChange={(e) => {
                      const side = e.target.value as Side;
                      setDraft((d) => ({ ...d, side, action: ACTIONS[side].includes(d.action) ? d.action : 'block' }));
                    }}
                    className={`h-11 ${field}`}
                  >
                    {(['input', 'output'] as const).map((s) => (
                      <option key={s} value={s}>
                        {t(`chatSettings.rules.side.${s}`)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t('chatSettings.rules.kindLabel')}
                    value={draft.kind}
                    onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as Kind }))}
                    className={`h-11 ${field}`}
                    data-testid="chat-settings-rule-kind"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`chatSettings.rules.kind.${k}`)}
                      </option>
                    ))}
                  </select>
                </div>
                {(draft.kind === 'terms' || draft.kind === 'regex') && (
                  <Input
                    aria-label={t(`chatSettings.rules.value.${draft.kind}`)}
                    placeholder={t(`chatSettings.rules.value.${draft.kind}`)}
                    value={draft.text}
                    onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                    className="h-11 text-base"
                    data-testid="chat-settings-rule-value"
                  />
                )}
                {draft.kind === 'pii' && (
                  <div className="grid grid-cols-2 gap-1">
                    {PII.map((p) => (
                      <label key={p} className="flex min-h-[44px] items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={draft.pii.includes(p)}
                          onChange={(e) => setDraft((d) => ({ ...d, pii: e.target.checked ? [...d.pii, p] : d.pii.filter((x) => x !== p) }))}
                          className={check}
                        />
                        {t(`chatSettings.rules.pii.${p}`)}
                      </label>
                    ))}
                  </div>
                )}
                <select
                  aria-label={t('chatSettings.rules.actionLabel')}
                  value={draft.action}
                  onChange={(e) => setDraft((d) => ({ ...d, action: e.target.value }))}
                  className={`h-11 ${field}`}
                >
                  {ACTIONS[draft.side].map((a) => (
                    <option key={a} value={a}>
                      {t(`chatSettings.rules.action.${a}`)}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={t('chatSettings.rules.message')}
                  placeholder={t('chatSettings.rules.message')}
                  value={draft.message}
                  maxLength={500}
                  onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value }))}
                  className="h-11 text-base"
                />
                <Button type="button" variant="outline" onClick={addRule} disabled={!draftMatch() || allRules >= CHAT_RULES_MAX} data-testid="chat-settings-add-rule">
                  <Plus strokeWidth={1.75} aria-hidden="true" />
                  {t('chatSettings.rules.add')}
                </Button>
              </div>
            </section>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {config && (
          <Button type="submit" size="lg" disabled={saving} className="w-full" data-testid="chat-settings-save">
            {saving && <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" />}
            {saving ? t('chatSettings.saving') : t('chatSettings.save')}
          </Button>
        )}
      </form>
    </Sheet>
  );
}
