import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Conversation } from '../../src/screens/Conversation';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const base = { id: 'kb-pol', name: 'Políticas', description: null, role: 'owner', documentCount: 0, updatedAt: 1, hasPending: false, isRunning: false };
const routes = (role: string, extra: Array<{ match: ReturnType<typeof on>; respond: () => Response }> = []) => [
  { match: on('GET', /\/session$/), respond: () => json({ turns: [], actions: [], pending: null, isRunning: false, access: { role, canWrite: role !== 'reader' } }) },
  { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [base] }) },
  ...extra,
];

// Web spec 045 FR-011 amendments 2026-12-03: the ⋮ of a base — its instructions, MCP tokens (owner) and
// chat settings — all edited inside the chat, which never sends people to the studio and back.
describe('Conversation ⋮ menu: manager options', () => {
  afterEach(() => vi.restoreAllMocks());

  it('an owner sees instructions, MCP tokens and chat settings; none of them leaves the chat', async () => {
    mockFetch(routes('owner', [{ match: on('GET', /\/mcp-tokens$/), respond: () => json({ tokens: [], endpoint: 'https://t.test/api/mcp/kb-pol' }) }]));
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as Location);
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    await userEvent.click(screen.getByRole('button', { name: 'Base options' }));
    expect(await screen.findByTestId('menu-system-prompt')).toBeInTheDocument();
    expect(screen.getByTestId('menu-chat-settings')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('menu-mcp'));
    expect(await screen.findByTestId('mcp-empty')).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  it('an admin manages the chat settings but not the MCP tokens (owner only)', async () => {
    mockFetch(routes('admin'));
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    await userEvent.click(screen.getByRole('button', { name: 'Base options' }));
    expect(await screen.findByTestId('menu-chat-settings')).toBeInTheDocument();
    expect(screen.queryByTestId('menu-mcp')).not.toBeInTheDocument();
  });

  it('creates an MCP token and shows its secret once', async () => {
    let tokens: unknown[] = [];
    const { calls } = mockFetch(
      routes('owner', [
        { match: on('GET', /\/mcp-tokens$/), respond: () => json({ tokens, endpoint: 'https://t.test/api/mcp/kb-pol' }) },
        {
          match: on('POST', /\/mcp-tokens$/),
          respond: () => {
            tokens = [{ id: 't1', name: 'Cursor', tokenPreview: 'dtk_…z', scopes: ['read', 'write'], documentCount: 0, lastUsedAt: null, expiresAt: null, revokedAt: null, createdAt: '2026-12-03' }];
            return json({ token: { id: 't1', name: 'Cursor', scopes: ['read', 'write'] }, secret: 'dtk_secret', endpoint: 'https://t.test/api/mcp/kb-pol' }, 201);
          },
        },
      ]),
    );
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Base options' }));
    await user.click(await screen.findByTestId('menu-mcp'));
    await user.type(await screen.findByTestId('mcp-name'), 'Cursor');
    await user.click(screen.getByTestId('mcp-write'));
    await user.click(screen.getByRole('button', { name: 'Create token' }));
    expect(await screen.findByTestId('mcp-created-secret')).toHaveTextContent('dtk_secret');
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(String(post.init.body))).toEqual({ name: 'Cursor', allowWrite: true });
    expect(await screen.findByTestId('mcp-tokens')).toHaveTextContent('Cursor');
  });

  it('edits the chat settings and saves the whole config', async () => {
    const config = { version: 1, visitorPrompt: null, defaultSkillId: null, toolIds: null, input: { maxLength: null, rules: [] }, output: { rules: [], auditMissingCitations: false } };
    const { calls } = mockFetch(
      routes('owner', [
        { match: on('GET', /\/chat-settings$/), respond: () => json({ config, tools: [], skills: [] }) },
        { match: on('PUT', /\/chat-settings$/), respond: () => json({ ok: true }) },
      ]),
    );
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Base options' }));
    await user.click(await screen.findByTestId('menu-chat-settings'));
    await user.type(await screen.findByTestId('chat-settings-visitor-prompt'), '  Ofrece una cita.  ');
    await user.type(screen.getByTestId('chat-settings-rule-value'), 'clave, contraseña');
    await user.click(screen.getByTestId('chat-settings-add-rule'));
    await user.click(screen.getByTestId('chat-settings-save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    const sent = JSON.parse(String(calls.find((c) => c.init.method === 'PUT')!.init.body)).config;
    expect(sent.visitorPrompt).toBe('Ofrece una cita.');
    expect(sent).not.toHaveProperty('systemPrompt');
    expect(sent.input.rules).toEqual([expect.objectContaining({ match: { kind: 'terms', terms: ['clave', 'contraseña'] }, action: 'block' })]);
  });

  // Web spec 106: a server before 0.130 still has the chat's own prompt; the sheet neither shows nor edits it.
  it('with an older server, hides the visitor field and sends its config back as it came', async () => {
    const config = { version: 1, systemPrompt: 'Viejo', defaultSkillId: null, toolIds: null, input: { maxLength: null, rules: [] }, output: { rules: [], auditMissingCitations: false } };
    const { calls } = mockFetch(
      routes('owner', [
        { match: on('GET', /\/chat-settings$/), respond: () => json({ config, tools: [], skills: [] }) },
        { match: on('PUT', /\/chat-settings$/), respond: () => json({ ok: true }) },
      ]),
    );
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Base options' }));
    await user.click(await screen.findByTestId('menu-chat-settings'));
    await user.click(await screen.findByTestId('chat-settings-save'));
    expect(screen.queryByTestId('chat-settings-visitor-prompt')).toBeNull();
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    const sent = JSON.parse(String(calls.find((c) => c.init.method === 'PUT')!.init.body)).config;
    expect(sent).toEqual(config);
  });

  it('shows the server reason when a save is refused', async () => {
    const config = { version: 1, visitorPrompt: null, defaultSkillId: null, toolIds: null, input: { maxLength: null, rules: [] }, output: { rules: [], auditMissingCitations: false } };
    mockFetch(
      routes('owner', [
        { match: on('GET', /\/chat-settings$/), respond: () => json({ config, tools: [], skills: [] }) },
        { match: on('PUT', /\/chat-settings$/), respond: () => json({ error: 'invalidRegex', ruleIds: ['r1'] }, 400) },
      ]),
    );
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Base options' }));
    await user.click(await screen.findByTestId('menu-chat-settings'));
    await user.click(await screen.findByTestId('chat-settings-save'));
    expect(await screen.findByRole('alert')).toHaveTextContent('A pattern is not a valid regular expression.');
  });

  it('a reader sees none of them', async () => {
    mockFetch(routes('reader'));
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    await userEvent.click(screen.getByRole('button', { name: 'Base options' }));
    await screen.findByTestId('kb-menu');
    expect(screen.queryByTestId('menu-system-prompt')).not.toBeInTheDocument();
    expect(screen.queryByTestId('menu-mcp')).not.toBeInTheDocument();
    expect(screen.queryByTestId('menu-chat-settings')).not.toBeInTheDocument();
  });

  it('edits the instructions: loads them, saves the change', async () => {
    const { calls } = mockFetch(
      routes('admin', [
        { match: on('GET', /\/system-prompt$/), respond: () => json({ systemPrompt: 'Eres un asistente.' }) },
        { match: on('PATCH', /\/system-prompt$/), respond: () => json({ systemPrompt: 'Responde corto.' }) },
      ]),
    );
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Base options' }));
    await user.click(await screen.findByTestId('menu-system-prompt'));
    const input = await screen.findByTestId('system-prompt-input');
    expect(input).toHaveValue('Eres un asistente.');
    await user.clear(input);
    await user.type(input, 'Responde corto.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PATCH')).toBe(true));
    const patch = calls.find((c) => c.init.method === 'PATCH')!;
    expect(patch.url).toMatch(/\/api\/chat\/knowledge-bases\/kb-pol\/system-prompt$/);
    expect(JSON.parse(String(patch.init.body))).toEqual({ systemPrompt: 'Responde corto.' });
    await waitFor(() => expect(screen.queryByTestId('system-prompt-form')).not.toBeInTheDocument());
  });
});
