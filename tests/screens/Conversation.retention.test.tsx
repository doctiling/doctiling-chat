// Web spec 094: an expired conversation is announced once; a long one suggests starting again.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Conversation, LONG_CONVERSATION } from '../../src/screens/Conversation';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const kbList = { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [] }) };
const session = (extra: Record<string, unknown>) => ({
  match: on('GET', /\/session$/),
  respond: () => json({ turns: [], actions: [], pending: null, isRunning: false, access: { role: 'owner', canWrite: true }, ...extra }),
});
const turns = (n: number) =>
  Array.from({ length: n }, (_, i) => [
    { id: `u${i}`, role: 'user', content: `Pregunta ${i}` },
    { id: `a${i}`, role: 'agent', content: `Respuesta ${i}` },
  ]).flat();

describe('conversation retention (web spec 094)', () => {
  it('[TS-009] says the previous conversation expired when the server erased it', async () => {
    mockFetch([kbList, session({ expired: true })]);
    renderApp(<Conversation kbId="kb-1" kbName="Salud" />);
    expect(await screen.findByTestId('conversation-expired')).toHaveTextContent(/expired/i);
  });

  it('says nothing for an ordinary empty conversation', async () => {
    mockFetch([kbList, session({})]);
    renderApp(<Conversation kbId="kb-1" kbName="Salud" />);
    await screen.findByText(/ask anything about this knowledge base/i);
    expect(screen.queryByTestId('conversation-expired')).toBeNull();
  });

  it(`[TS-010] from ${LONG_CONVERSATION} messages of the person it suggests a new one, whose button clears it`, async () => {
    mockFetch([kbList, session({ turns: turns(LONG_CONVERSATION) })]);
    renderApp(<Conversation kbId="kb-1" kbName="Salud" />);
    const note = await screen.findByTestId('conversation-long');
    await userEvent.click(within(note).getByRole('button', { name: 'Start a new one' }));
    expect(await screen.findByTestId('clear-confirm')).toBeInTheDocument();
  });

  it('below that it suggests nothing', async () => {
    mockFetch([kbList, session({ turns: turns(LONG_CONVERSATION - 1) })]);
    renderApp(<Conversation kbId="kb-1" kbName="Salud" />);
    await screen.findByText(`Respuesta ${LONG_CONVERSATION - 2}`);
    expect(screen.queryByTestId('conversation-long')).toBeNull();
  });
});
