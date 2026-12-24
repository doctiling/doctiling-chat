// The only door to the tenant's API (contracts/chat-api.md). Same origin, the
// studio session cookie is the credential: a 401 sends the person to the
// studio's sign-in with a return URL; a bare 404 on /api/chat/* means the chat
// is not enabled for this tenant. NDJSON streams are read line by line.

import { OFFLINE_COPY_HEADER } from '../pwa';
import { reportApiAnswer } from './online';

export type ApiErrorBody = { error: string; messageKey?: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** The dictionary key the server chose for this cause (spec 085: shown when the chat has it). */
  readonly messageKey?: string;
  constructor(status: number, code: string, messageKey?: string) {
    super(`${status} ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.messageKey = messageKey;
  }
}

/** Spec 085: a refusal without a JSON code (a platform page, a proxy) still has a cause. */
export function codeFromStatus(status: number): string {
  if (status === 402) return 'credit_exceeded';
  if (status === 413) return 'file_too_large';
  if (status === 415) return 'unsupported_type';
  if (status === 429) return 'rate_limited';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  return 'unknown';
}

export type ReportReason = 'harmful' | 'wrong';
/** The server refuses a longer one. */
const MAX_REPORTED = 20_000;

export type ChatApiConfig = {
  /** Prefix of the API, '' for the same origin (default) or an origin in tests. */
  apiBase?: string;
  /** Studio sign-in page; gets `?callbackUrl=<current path>` appended on 401. */
  signInHref: string;
  /** Called once when a /api/chat/* route answers 404 without a body (chat disabled, FR-027). */
  onDisabled?: () => void;
  /** Top-level navigation (default window.location.assign); injectable for tests. */
  navigateTo?: (url: string) => void;
};

async function parseError(res: Response): Promise<ApiErrorBody | null> {
  try {
    const body = (await res.json()) as Partial<ApiErrorBody>;
    if (body && typeof body.error === 'string') return { error: body.error, messageKey: body.messageKey };
  } catch {
    /* no JSON body */
  }
  return null;
}

export function signInUrl(signInHref: string, currentUrl: string): string {
  const sep = signInHref.includes('?') ? '&' : '?';
  return `${signInHref}${sep}callbackUrl=${encodeURIComponent(currentUrl)}`;
}

/** Port of doctiling-web `readNdjson`: one JSON per line, partial lines buffered. */
export async function* readNdjson<T>(response: Response): AsyncGenerator<T> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = (line: string): T | undefined => {
    const trimmed = line.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return undefined;
    }
  };
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const parsed = parse(line);
      if (parsed !== undefined) yield parsed;
    }
  }
  const tail = parse(buffer);
  if (tail !== undefined) yield tail;
}

// ---- Typed endpoints -------------------------------------------------------

export type MeView = {
  email: string;
  name: string | null;
  role: 'admin' | 'collaborator' | 'guest';
  tenant: { host: string; name: string };
  /** The language the person chose on any device (web >= 0.109.0); null/absent = not chosen yet. */
  locale?: 'es' | 'en' | null;
};

export type KnowledgeBaseItem = {
  id: string;
  name: string;
  description: string | null;
  role: 'owner' | 'admin' | 'collaborator' | 'reader';
  documentCount: number;
  updatedAt: number;
  hasPending: boolean;
  isRunning: boolean;
  /** The base's published wiki (`/{locale}/p/{wikiId}`); null/absent = none. */
  wikiId?: string | null;
  /** The base's public chat (`/{locale}/c/{slug}`), when on and not blocked; null/absent = none. */
  publicChatSlug?: string | null;
  /** Public mode only (web spec 076): the instance keeps visitor questions for this many days. */
  contentNotice?: { retentionDays: number };
};

/** A document a step read (the server's `sources`): what the sources row is built from. */
export type ActivitySource = { id: string; title: string; blockNumber?: number };

export type Activity = { toolName: string; labelKey: string; target?: string; sources?: ActivitySource[] };

/** A document the person pointed the question at with `@` (client-side only: the server keeps `content` = the query). */
export type TurnReference = { id: string; title: string };

export type Turn = {
  id: string;
  role: 'user' | 'agent';
  content: string;
  activity?: Activity[];
  timestamp?: string;
  createdAt?: string;
  /** Mentions shown as tags under a user turn; never sent back, never persisted here. */
  references?: TurnReference[];
  /** Spec 085 FR-009: the answer was cut by the connection; shown as such, with a retry. */
  interrupted?: boolean;
};

export type Pending = {
  id: string;
  toolName: string;
  summaryKey: string;
  summaryValues: Record<string, string>;
  turnId?: string;
  createdAt?: string;
};

/** What the server decided about the person on this base; the client only shows it (never pre-decides). */
export type SessionAccess = {
  role: 'owner' | 'admin' | 'collaborator' | 'reader';
  canWrite: boolean;
};

/** doctiling-web spec 086 extension: what one agent turn changed, to keep or undo it. */
export type TurnChange = {
  turnId: string;
  state: 'open' | 'kept' | 'undone';
  documents: { id: string; title: string }[];
};

/** One scheduled job of a base (web spec 045 FR-011 amendment 2026-12-06 d), as the studio's automations panel shows it. */
export type ChatJob = {
  id: string;
  name: string;
  status: 'active' | 'paused' | 'suspended';
  cron: string;
  timezone: string;
  nextRunAt: string | null;
  ownerEmail: string | null;
  /** Proposed from a chat and waiting for an owner or admin to activate it. */
  pendingActivation: boolean;
  suspendedReason: string | null;
};
export type ChatJobs = { canManage: boolean; jobs: ChatJob[] };

/** What the chat may change of a job (web >= 0.113.0); the contract stays a studio decision. */
export type JobSchedule =
  | { kind: 'daily'; time: string }
  | { kind: 'weekly'; weekday: number; time: string }
  | { kind: 'every_hours'; hours: number }
  | { kind: 'cron'; expr: string };
export type ChatJobDetail = { id: string; name: string; prompt: string; schedule: JobSchedule; timezone: string };
export type ChatJobPatch = { name?: string; prompt?: string; schedule?: Exclude<JobSchedule, { kind: 'cron' }> };

export type TurnChangeResult = { state: 'kept' | 'undone'; restored: number; skipped: number };

export type SessionView = {
  turns: Turn[];
  actions: unknown[];
  pending: Pending | null;
  isRunning: boolean;
  config?: unknown;
  access?: SessionAccess;
  /** Absent on a server older than the extension: the chat then shows no keep/undo bar. */
  changes?: TurnChange[];
  /** Web spec 094: this read erased a conversation idle past its days (said once). */
  expired?: boolean;
};

export type AgentEvent = {
  status: 'Thinking' | 'Tool' | 'Applied' | 'Streaming' | 'Confirm' | 'Truncated' | 'Notice' | 'Done' | 'Error';
  role: 'model' | 'tools' | 'system';
  analysisChunk?: string;
  activity?: Activity;
  action?: unknown;
  pending?: Pending;
  noticeKey?: string;
  error?: { code: string; message?: string };
};

export type DocumentView = {
  id: string;
  title: string;
  type: 'text' | 'database' | 'graph';
  markdown: string;
  updatedAt: number | null;
  /** A text document block by block (web >= 0.112.0): block n is `blocks[n - 1]`, so a citation opens on it. */
  blocks?: string[];
};

/** One row of GET …/documents: only what the person may read, variants flattened under `parentTitle`. */
export type DocumentListItem = {
  id: string;
  title: string;
  type: 'text' | 'database' | 'graph';
  visibility: 'shared' | 'private';
  parentTitle?: string;
  indexed: boolean;
};

/** Upper bound of `referencedDocumentIds` per question (the server enforces the same). */
export const MAX_REFERENCES = 10;

/** spec 054: what a chat-created document needs; it is always created unindexed. */
export type NewDocumentInput = { type: 'text' | 'database' | 'graph'; title: string; content?: string };

export type ConvertedSheet = { name: string; rowCount: number; columnCount: number; table: { columns: unknown[]; rows: unknown[] } };

/** POST …/documents/convert: what the file holds; nothing is saved until createDocument. */
/** `doubtfulPages`: pages whose reading may be wrong or missing; the person is told before a document is made. */
export type ConvertResult = (
  | { kind: 'text'; title: string; markdown: string; graph?: string }
  | { kind: 'sheets'; title: string; sheets: ConvertedSheet[] }
) & { doubtfulPages?: number[] };

export type GenerateBody = { topic: string; deepReasoning?: boolean; locale?: 'en' | 'es' };

export type GenerateEvent =
  | { status: 'Thinking'; thinkingChunk?: string }
  | { status: 'Drafting'; analysisChunk?: string }
  | { status: 'Saved'; document: DocumentListItem }
  | { status: 'Error'; code: string };

export type IndexResult = { id: string; ok: boolean; reason?: 'forbidden' | 'not_found' | 'index_failed' };

export type AgentBody =
  | {
      query: string;
      referencedDocumentIds?: string[];
      /** The document open next to the chat (web spec 086 extension). */
      activeDocumentId?: string;
      /** The chat's language: the agent's reply and the base's refusals come in it, whatever the browser prefers. */
      locale?: 'es' | 'en';
    }
  | { resume: { pendingId: string; approved: boolean } };

/**
 * spec 068 (doctiling-web): the person's time zone, a studio-wide preference shared with the chat.
 * `timezone` null = the instance zone applies; `effective` is what dates are shown in.
 */
export type TimezoneView = { timezone: string | null; instanceTimezone: string; effective: string };

export type ChatSelectableTool = {
  id: string;
  kind: string;
  name: string;
  displayName: string;
  description: string;
  enabled: boolean;
  access: 'external' | 'read';
  disabledInBase: boolean;
};

/** A guardrail rule of a base's chat (doctiling-web nb/90); the server validates it on save. */
export type ChatRuleMatch =
  | { kind: 'regex'; pattern: string }
  | { kind: 'terms'; terms: string[] }
  | { kind: 'pii'; types: Array<'email' | 'phone' | 'card' | 'national_id'> }
  | { kind: 'injection' };
export type ChatRule = { id: string; match: ChatRuleMatch; action: string; message?: string };

export type ChatConfig = {
  version: 1;
  /** Web spec 106: what only the public chat's visitors get, on top of the base prompt. Absent on older servers. */
  visitorPrompt?: string | null;
  /** Servers before web spec 106 (0.130): the chat's own prompt. Kept as it came, never edited here. */
  systemPrompt?: string | null;
  defaultSkillId: string | null;
  /** null = the person's own tools; a list = exactly these. */
  toolIds: string[] | null;
  /** Web spec 094: days an idle conversation lasts in this base; null = the instance's. Absent on older servers. */
  sessionRetentionDays?: number | null;
  input: { maxLength: number | null; rules: ChatRule[] };
  output: { rules: ChatRule[]; auditMissingCitations: boolean };
};

export type ChatSettingsView = { config: ChatConfig; tools: ChatSelectableTool[]; skills: ChatSelectableTool[] };

export type McpTokenItem = {
  id: string;
  name: string;
  tokenPreview: string;
  scopes: string[];
  documentCount: number;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};
export type McpTokensView = { tokens: McpTokenItem[]; endpoint: string };
export type McpTokenCreated = { token: { id: string; name: string; scopes: string[] }; secret: string; endpoint: string };

// ---- Inbox (web spec 095) ---------------------------------------------------

export type NotificationLinkView = {
  kind: 'document' | 'run' | 'kb' | 'settings';
  id: string;
  knowledgeBaseId: string | null;
  title?: string;
  gone?: boolean;
};

export type NotificationView = {
  id: string;
  kind: string;
  titleKey: string;
  params: Record<string, string | number>;
  links: NotificationLinkView[];
  knowledgeBaseId: string | null;
  createdAt: string;
  read: boolean;
};

/** A text document's Markdown for the manual editor; `version` goes back with the save (409 'conflict' if it moved). */
/** Owner 2026-12-05: a table as the chat edits it — values keyed by column name, rows by id. */
export type ChatTableColumn = { name: string; type: string; options?: string[]; multiple?: boolean };
export type ChatTable = { title: string; locked: boolean; columns: ChatTableColumn[]; rows: Array<{ id: string; values: Record<string, string> }> };
export type ChatTableEdit =
  | { kind: 'append'; values: Record<string, string> }
  | { kind: 'update'; rowId: string; values: Record<string, string> }
  | { kind: 'delete'; rowIds: string[] };

/** `blocks`: the document's blocks in order (web ≥ 0.107.0), so the editor shows the studio's cut. */
export type DocumentMarkdown = { title: string; markdown: string; version: string; blocks?: string[] };
export type Trashed = { ok: true; retentionDays: number };

export type PushSubscriptionJson = { endpoint: string; keys: { p256dh: string; auth: string } };

export type ChatApi = {
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
  me: () => Promise<MeView>;
  /** Stores the chosen language on the account (web >= 0.109.0), so every device shows it. */
  saveLocale?: (locale: 'es' | 'en') => Promise<void>;
  /** The base's scheduled jobs (web >= 0.110.0); owners and admins manage them, anyone else gets an empty list. */
  jobs?: (kbId: string) => Promise<ChatJobs>;
  /** Activates or pauses a job (owner or admin; the studio's validation). */
  setJobStatus?: (kbId: string, jobId: string, status: 'active' | 'paused') => Promise<void>;
  /** Remove a scheduled job (web >= 0.112.0); owners and admins only. Its run history stays until the retention ends. */
  deleteJob?: (kbId: string, jobId: string) => Promise<void>;
  /** A job's name, instructions and schedule, to edit them (web >= 0.113.0). */
  job?: (kbId: string, jobId: string) => Promise<ChatJobDetail>;
  /** Change a job's name, instructions or schedule; the server validates it as the studio does (422 'job_invalid'). */
  updateJob?: (kbId: string, jobId: string, patch: ChatJobPatch) => Promise<void>;
  /** GET /api/me/timezone (studio route, same session). */
  timezone: () => Promise<TimezoneView>;
  /** PUT /api/me/timezone with `{ timezone }`; null = back to the instance zone. 400 `invalid_timezone`. */
  setTimezone: (timezone: string | null) => Promise<TimezoneView>;
  knowledgeBases: () => Promise<{ items: KnowledgeBaseItem[] }>;
  session: (kbId: string) => Promise<SessionView>;
  clearSession: (kbId: string) => Promise<Response>;
  document: (kbId: string, docId: string) => Promise<DocumentView>;
  documents: (kbId: string) => Promise<{ items: DocumentListItem[] }>;
  /** NDJSON stream; the caller iterates with readNdjson and aborts with the signal. */
  agent: (kbId: string, body: AgentBody, signal: AbortSignal) => Promise<Response>;
  /** Tells whoever answers for the base that an answer is harmful or wrong. Absent in the public chat. */
  reportAnswer?: (kbId: string, report: { reason: ReportReason; answer: string }) => Promise<void>;
  /** Keep or undo what one agent turn changed (web spec 086 extension). Absent in the public chat. */
  turnChanges?: (kbId: string, turnId: string, action: 'keep' | 'undo') => Promise<TurnChangeResult>;
  createDocument: (kbId: string, input: NewDocumentInput) => Promise<DocumentListItem>;
  convertDocument: (kbId: string, file: File, signal?: AbortSignal) => Promise<ConvertResult>;
  /** NDJSON stream of GenerateEvent, ending in Saved or Error. */
  generateDocument: (kbId: string, body: GenerateBody, signal: AbortSignal) => Promise<Response>;
  indexDocuments: (kbId: string, documentIds: string[]) => Promise<IndexResult[]>;
  /** Web spec 045 FR-011 amendment 2026-12-05: to the trash, with the studio's rule. Absent in the public chat. */
  deleteDocument?: (kbId: string, docId: string) => Promise<Trashed>;
  /** The base to the trash with its documents; owner only (403 'forbidden_owner'). Absent in the public chat. */
  deleteKnowledgeBase?: (kbId: string) => Promise<Trashed>;
  /** Manual edit of a text document, whole (409 'not_text' for tables and graphs). Absent in the public chat. */
  documentMarkdown?: (kbId: string, docId: string) => Promise<DocumentMarkdown>;
  /** `autoIndex` false leaves the changed blocks pending (`indexing: 'deferred'`); absent = index. */
  saveDocumentMarkdown?: (
    kbId: string,
    docId: string,
    markdown: string,
    version: string,
    autoIndex?: boolean,
  ) => Promise<{ version: string; indexing?: 'queued' | 'deferred' }>;
  /** Owner 2026-12-05: a table document read and edited from the chat (rows and cells). */
  documentTable?: (kbId: string, docId: string) => Promise<ChatTable>;
  editDocumentTable?: (kbId: string, docId: string, edit: ChatTableEdit) => Promise<ChatTable>;
  /** Web spec 045 FR-011 amendment 2026-12-03: a new base with a name and a system prompt (the rest by default). Absent in the public chat. */
  createKnowledgeBase?: (input: { name: string; systemPrompt?: string }) => Promise<{ id: string; name: string }>;
  /** The base's system prompt, for whoever manages it (403 otherwise). Absent in the public chat. */
  systemPrompt?: (kbId: string) => Promise<string>;
  setSystemPrompt?: (kbId: string, systemPrompt: string) => Promise<string>;
  /** The base's MCP tokens (owner only, 403 otherwise; web FR-011 amendment 2026-12-03 b). Absent in the public chat. */
  mcpTokens?: (kbId: string) => Promise<McpTokensView>;
  createMcpToken?: (kbId: string, input: { name: string; allowWrite: boolean }) => Promise<McpTokenCreated>;
  revokeMcpToken?: (kbId: string, tokenId: string) => Promise<void>;
  /** The base's chat settings (whoever manages it). A rejected save is an ApiError whose code is the reason. */
  chatSettings?: (kbId: string) => Promise<ChatSettingsView>;
  setChatSettings?: (kbId: string, config: ChatConfig | null) => Promise<void>;
  /** Spec 072 (doctiling-web): the change-signal stream of a base (`GET /api/realtime?kb=`), same session. */
  realtimeUrl: (kbId: string) => string;
  /** Web spec 095: the person's own signals (their inbox), no base. Absent in the public chat. */
  personalRealtimeUrl?: () => string;
  /** Web spec 095: the person's inbox, as in the studio. Absent in the public chat. */
  notifications?: () => Promise<{ items: NotificationView[]; unread: number }>;
  updateNotifications?: (action: 'read' | 'dismiss', target: { ids: string[] } | { all: true }) => Promise<{ unread: number }>;
  /** Web spec 095: the server's VAPID public key (null = push off) and this device's subscription. */
  pushKey?: () => Promise<string | null>;
  subscribePush?: (subscription: PushSubscriptionJson) => Promise<void>;
  /** Forgets this device's subscription; resolves to whether the server knew it. */
  unsubscribePush?: (endpoint: string) => Promise<boolean>;
};

export function createChatApi({ apiBase = '', signInHref, onDisabled, navigateTo }: ChatApiConfig): ChatApi {
  const base = apiBase.replace(/\/+$/, '');
  const go = navigateTo ?? ((url: string) => window.location.assign(url));
  let disabledSeen = false;

  /**
   * fetch against `${apiBase}${path}` with the session cookie. 401 → studio
   * sign-in with return (FR-002); bare 404 → chat disabled (FR-027). Other
   * non-2xx responses throw ApiError with the body's `error` code.
   */
  async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const { headers, ...rest } = init;
    const h = new Headers(headers);
    h.set('Accept', h.get('Accept') ?? 'application/json, application/x-ndjson');
    // FormData sets its own multipart boundary; forcing JSON would break the upload.
    if (rest.body && !(rest.body instanceof FormData) && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, { ...rest, headers: h, credentials: 'same-origin' });
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw new ApiError(0, 'aborted');
      throw new ApiError(0, 'network');
    }
    reportApiAnswer(res.headers?.get?.(OFFLINE_COPY_HEADER) === '1');
    if (res.ok) return res;
    const body = await parseError(res);
    if (res.status === 401) {
      go(signInUrl(signInHref, `${window.location.pathname}${window.location.search}`));
      throw new ApiError(401, body?.error ?? 'unauthenticated', body?.messageKey);
    }
    // Only the chat's own routes say "chat disabled" with a bare 404; a missing studio route
    // (/api/me/*) is an ordinary not-found.
    if (res.status === 404 && !body && path.startsWith('/api/chat/')) {
      if (!disabledSeen) {
        disabledSeen = true;
        onDisabled?.();
      }
      throw new ApiError(404, 'chat_disabled');
    }
    throw new ApiError(res.status, body?.error ?? codeFromStatus(res.status), body?.messageKey);
  }

  async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await apiFetch(path, init);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  const kb = (kbId: string) => `/api/chat/knowledge-bases/${encodeURIComponent(kbId)}`;

  return {
    fetch: apiFetch,
    realtimeUrl: (kbId) => `${base}/api/realtime?kb=${encodeURIComponent(kbId)}`,
    me: () => apiJson<MeView>('/api/chat/me'),
    jobs: (kbId) => apiJson<ChatJobs>(`${kb(kbId)}/jobs`),
    job: (kbId, jobId) => apiJson<ChatJobDetail>(`${kb(kbId)}/jobs/${encodeURIComponent(jobId)}`),
    updateJob: async (kbId, jobId, patch) => {
      await apiJson<unknown>(`${kb(kbId)}/jobs/${encodeURIComponent(jobId)}`, { method: 'PATCH', body: JSON.stringify(patch) });
    },
    deleteJob: async (kbId, jobId) => {
      await apiJson<{ ok: boolean }>(`${kb(kbId)}/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
    },
    setJobStatus: async (kbId, jobId, status) => {
      await apiJson<{ status: string }>(`${kb(kbId)}/jobs/${encodeURIComponent(jobId)}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
    },
    saveLocale: async (locale) => {
      await apiJson<{ locale: string }>('/api/chat/me/locale', { method: 'PUT', body: JSON.stringify({ locale }) });
    },
    timezone: () => apiJson<TimezoneView>('/api/me/timezone'),
    setTimezone: (timezone) => apiJson<TimezoneView>('/api/me/timezone', { method: 'PUT', body: JSON.stringify({ timezone }) }),
    knowledgeBases: () => apiJson<{ items: KnowledgeBaseItem[] }>('/api/chat/knowledge-bases'),
    session: (kbId) => apiJson<SessionView>(`${kb(kbId)}/session`),
    clearSession: (kbId) => apiFetch(`${kb(kbId)}/session/clear`, { method: 'POST' }),
    document: (kbId, docId) => apiJson<DocumentView>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}`),
    documents: (kbId) => apiJson<{ items: DocumentListItem[] }>(`${kb(kbId)}/documents`),
    agent: (kbId, body, signal) => apiFetch(`${kb(kbId)}/agent`, { method: 'POST', body: JSON.stringify(body), signal }),
    reportAnswer: async (kbId, { reason, answer }) => {
      await apiJson<unknown>(`${kb(kbId)}/answer-reports`, { method: 'POST', body: JSON.stringify({ reason, answer: answer.slice(0, MAX_REPORTED) }) });
    },
    turnChanges: (kbId, turnId, action) =>
      apiJson<TurnChangeResult>(`${kb(kbId)}/session/changes/${encodeURIComponent(turnId)}`, { method: 'POST', body: JSON.stringify({ action }) }),
    createDocument: async (kbId, input) =>
      (await apiJson<{ document: DocumentListItem }>(`${kb(kbId)}/documents`, { method: 'POST', body: JSON.stringify(input) })).document,
    convertDocument: (kbId, file, signal) => {
      const form = new FormData();
      form.append('file', file);
      return apiJson<ConvertResult>(`${kb(kbId)}/documents/convert`, { method: 'POST', body: form, signal });
    },
    generateDocument: (kbId, body, signal) =>
      apiFetch(`${kb(kbId)}/documents/generate`, { method: 'POST', body: JSON.stringify(body), signal }),
    indexDocuments: async (kbId, documentIds) =>
      (await apiJson<{ results: IndexResult[] }>(`${kb(kbId)}/documents/index`, { method: 'POST', body: JSON.stringify({ documentIds }) })).results,
    deleteDocument: (kbId, docId) => apiJson<Trashed>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' }),
    deleteKnowledgeBase: (kbId) => apiJson<Trashed>(kb(kbId), { method: 'DELETE' }),
    documentMarkdown: (kbId, docId) => apiJson<DocumentMarkdown>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}/content`),
    saveDocumentMarkdown: (kbId, docId, markdown, version, autoIndex) =>
      apiJson<{ version: string; indexing?: 'queued' | 'deferred' }>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}/content`, {
        method: 'PUT',
        body: JSON.stringify({ markdown, version, ...(autoIndex === undefined ? {} : { autoIndex }) }),
      }),
    documentTable: (kbId, docId) => apiJson<ChatTable>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}/table`),
    editDocumentTable: (kbId, docId, edit) =>
      apiJson<ChatTable>(`${kb(kbId)}/documents/${encodeURIComponent(docId)}/table`, { method: 'POST', body: JSON.stringify(edit) }),
    createKnowledgeBase: async (input) =>
      (await apiJson<{ knowledgeBase: { id: string; name: string } }>('/api/chat/knowledge-bases', { method: 'POST', body: JSON.stringify(input) })).knowledgeBase,
    systemPrompt: async (kbId) => (await apiJson<{ systemPrompt: string }>(`${kb(kbId)}/system-prompt`)).systemPrompt,
    setSystemPrompt: async (kbId, systemPrompt) =>
      (await apiJson<{ systemPrompt: string }>(`${kb(kbId)}/system-prompt`, { method: 'PATCH', body: JSON.stringify({ systemPrompt }) })).systemPrompt,
    mcpTokens: (kbId) => apiJson<McpTokensView>(`${kb(kbId)}/mcp-tokens`),
    createMcpToken: (kbId, input) => apiJson<McpTokenCreated>(`${kb(kbId)}/mcp-tokens`, { method: 'POST', body: JSON.stringify(input) }),
    revokeMcpToken: async (kbId, tokenId) => {
      await apiJson<void>(`${kb(kbId)}/mcp-tokens/${encodeURIComponent(tokenId)}`, { method: 'DELETE' });
    },
    personalRealtimeUrl: () => `${base}/api/realtime`,
    notifications: () => apiJson<{ items: NotificationView[]; unread: number }>('/api/chat/me/notifications'),
    updateNotifications: (action, target) =>
      apiJson<{ unread: number }>('/api/chat/me/notifications', { method: 'POST', body: JSON.stringify({ action, ...target }) }),
    pushKey: async () => (await apiJson<{ vapidPublicKey: string | null }>('/api/chat/me/push')).vapidPublicKey,
    subscribePush: async (subscription) => {
      await apiJson<{ ok: true }>('/api/chat/me/push', { method: 'POST', body: JSON.stringify({ subscription }) });
    },
    unsubscribePush: async (endpoint) =>
      (await apiJson<{ ok: boolean }>('/api/chat/me/push', { method: 'DELETE', body: JSON.stringify({ endpoint }) })).ok,
    chatSettings: (kbId) => apiJson<ChatSettingsView>(`${kb(kbId)}/chat-settings`),
    setChatSettings: async (kbId, config) => {
      await apiJson<{ ok: true }>(`${kb(kbId)}/chat-settings`, { method: 'PUT', body: JSON.stringify({ config }) });
    },
  };
}
