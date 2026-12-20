// Owner 2026-12-03: the chat's tool list follows the base's Tools tab — only custom tools switched on there.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Conversation } from '../../src/screens/Conversation';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const config = { version: 1, visitorPrompt: null, defaultSkillId: null, toolIds: null, input: { maxLength: null, rules: [] }, output: { rules: [], auditMissingCitations: false } };
const tool = (id: string, displayName: string, disabledInBase: boolean) => ({ id, kind: 'webhook', name: id, displayName, description: `${displayName} desc`, enabled: true, access: 'external', disabledInBase });
const routes = (tools: unknown[]) => [
  { match: on('GET', /\/session$/), respond: () => json({ turns: [], actions: [], pending: null, isRunning: false, access: { role: 'owner', canWrite: true } }) },
  { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [] }) },
  { match: on('GET', /\/chat-settings$/), respond: () => json({ config, tools, skills: [] }) },
];

async function openSettings() {
  renderApp(<Conversation kbId="kb-1" kbName="Salud" />);
  await screen.findByText(/ask anything about this knowledge base/i);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Base options' }));
  await user.click(await screen.findByTestId('menu-chat-settings'));
  return user;
}

describe('chat settings: custom tools', () => {
  it('with none switched on in the base it says so and offers nothing to tick', async () => {
    mockFetch(routes([tool('ea', 'EA', true), tool('fx', 'Facturas', true)]));
    await openSettings();
    expect(await screen.findByTestId('chat-settings-no-tools')).toHaveTextContent('No custom tool is on in this base (2 off)');
    expect(screen.queryByTestId('chat-settings-limit-tools')).toBeNull();
    expect(screen.queryByText('EA')).toBeNull();
  });

  it('lists only the ones switched on, and counts the rest', async () => {
    mockFetch(routes([tool('ea', 'EA', true), tool('fx', 'Facturas', false)]));
    const user = await openSettings();
    await user.click(await screen.findByTestId('chat-settings-limit-tools'));
    const list = await screen.findByTestId('chat-settings-tools');
    expect(list).toHaveTextContent('Facturas');
    expect(list).not.toHaveTextContent('EA');
    expect(screen.getByTestId('chat-settings-tools-off')).toHaveTextContent('1 off in this base');
  });
});
