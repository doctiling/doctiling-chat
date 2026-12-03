import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Conversation } from '../../src/screens/Conversation';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const session = () => json({ turns: [], actions: [], pending: null, isRunning: false });
const base = { id: 'kb-pol', name: 'Políticas', description: null, role: 'reader', documentCount: 0, updatedAt: 1, hasPending: false, isRunning: false };
const routes = (extra: Record<string, unknown>) => [
  { match: on('GET', /\/session$/), respond: session },
  { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [{ ...base, ...extra }] }) },
];

// The ⋮ of the header links to what the base has published — its wiki and its public chat —
// each only when it exists, opened in a new tab. No "share" button any more.
describe('Conversation ⋮ menu: wiki and public chat links', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows both when the base has a wiki and a public chat, and opens them in a new tab', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    mockFetch(routes({ wikiId: 'pub-1', publicChatSlug: 'slug-1' }));
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Base options' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open the wiki' }));
    expect(open).toHaveBeenCalledWith('/en/p/pub-1', '_blank', 'noopener,noreferrer');
    await userEvent.click(screen.getByRole('button', { name: 'Base options' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open the public chat' }));
    expect(open).toHaveBeenCalledWith('/en/c/slug-1', '_blank', 'noopener,noreferrer');
    expect(screen.queryByRole('button', { name: /share/i })).not.toBeInTheDocument();
  });

  it('shows only what exists', async () => {
    const { calls } = mockFetch(routes({ wikiId: null, publicChatSlug: 'slug-1' }));
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/api/chat/knowledge-bases'))).toBe(true));
    await userEvent.click(screen.getByTestId('kb-menu-open'));
    expect(await screen.findByTestId('open-public-chat')).toBeInTheDocument();
    expect(screen.queryByTestId('open-wiki')).not.toBeInTheDocument();
  });

  it('shows nothing when the base has published neither (or the host is older)', async () => {
    const { calls } = mockFetch(routes({}));
    renderApp(<Conversation kbId="kb-pol" kbName="Políticas" />);
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/api/chat/knowledge-bases'))).toBe(true));
    expect(screen.queryByTestId('open-wiki')).not.toBeInTheDocument();
    expect(screen.queryByTestId('open-public-chat')).not.toBeInTheDocument();
  });
});
