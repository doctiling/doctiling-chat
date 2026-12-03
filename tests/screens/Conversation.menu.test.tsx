import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Conversation } from '../../src/screens/Conversation';
import { studioPanelHref } from '../../src/components/KbMenuSheet';
import { HOST, json, mockFetch, on, renderApp } from '../helpers/render';

const base = { id: 'kb-pol', name: 'Políticas', description: null, role: 'owner', documentCount: 0, updatedAt: 1, hasPending: false, isRunning: false };
const routes = (role: string, extra: Array<{ match: ReturnType<typeof on>; respond: () => Response }> = []) => [
  { match: on('GET', /\/session$/), respond: () => json({ turns: [], actions: [], pending: null, isRunning: false, access: { role, canWrite: role !== 'reader' } }) },
  { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [base] }) },
  ...extra,
];

// Web spec 045 FR-011 amendment 2026-12-03: the ⋮ of a base — its instructions edited here,
// MCP tokens and chat settings opened in the studio — for whoever manages it.
describe('Conversation ⋮ menu: manager options', () => {
  afterEach(() => vi.restoreAllMocks());

  it('an owner sees instructions, MCP tokens and chat settings; the studio ones open its settings tab', async () => {
    mockFetch(routes('owner'));
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as Location);
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    await userEvent.click(screen.getByRole('button', { name: 'Base options' }));
    expect(await screen.findByTestId('menu-system-prompt')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('menu-mcp'));
    expect(assign).toHaveBeenCalledWith(`${HOST.studioHref}/kb-pol?panel=mcp`);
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

  it('builds the studio settings link under the studio path', () => {
    expect(studioPanelHref('/es/kb/', 'a b', 'chat')).toBe('/es/kb/a%20b?panel=chat');
  });
});
