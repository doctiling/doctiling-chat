// Owner 2026-12-03: a base's wiki and public chat open inside the chat (navigable, with a way back) and can be shared.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Published } from '../../src/screens/Published';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const base = { id: 'kb-1', name: 'Salud', description: null, role: 'owner', documentCount: 2, updatedAt: 1, hasPending: false, isRunning: false };
const list = (extra: Record<string, unknown>) => [{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [{ ...base, ...extra }] }) }];

describe('published pages inside the chat', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the wiki in place, with a way back to the conversation', async () => {
    mockFetch(list({ wikiId: 'pub-1' }));
    renderApp(<Published kbId="kb-1" kind="wiki" />);
    expect(await screen.findByTestId('published-frame')).toHaveAttribute('src', '/en/p/pub-1');
    expect(screen.getByRole('heading')).toHaveTextContent('Salud · Wiki');
    await userEvent.click(screen.getByTestId('published-back'));
    expect(window.location.pathname).toMatch(/\/kb\/kb-1$/);
  });

  it('shows the public chat in place', async () => {
    mockFetch(list({ publicChatSlug: 'salud' }));
    renderApp(<Published kbId="kb-1" kind="chat" />);
    expect(await screen.findByTestId('published-frame')).toHaveAttribute('src', '/en/c/salud');
  });

  it('says so when the base has not published it', async () => {
    mockFetch(list({}));
    renderApp(<Published kbId="kb-1" kind="wiki" />);
    expect(await screen.findByTestId('published-missing')).toBeInTheDocument();
    expect(screen.queryByTestId('published-share')).toBeNull();
  });

  it('shares the absolute link: copy, and the usual places', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mockFetch(list({ wikiId: 'pub-1' }));
    renderApp(<Published kbId="kb-1" kind="wiki" />);
    await userEvent.click(await screen.findByTestId('published-share'));
    const url = `${window.location.origin}/en/p/pub-1`;
    expect(await screen.findByTestId('share-url')).toHaveTextContent(url);
    await userEvent.click(screen.getByTestId('share-copy'));
    expect(writeText).toHaveBeenCalledWith(url);
    expect(screen.getByTestId('share-whatsapp')).toHaveAttribute('href', expect.stringContaining(encodeURIComponent(url)));
  });
});
