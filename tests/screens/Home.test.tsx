import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, ndjson, on, renderChatApp, setViewport } from '../helpers/render';

const items = [
  { id: 'kb-1', name: 'Políticas', description: 'HR policies', role: 'reader', documentCount: 1, updatedAt: 1, hasPending: false, isRunning: false },
  { id: 'kb-2', name: 'Finanzas', description: null, role: 'collaborator', documentCount: 1, updatedAt: 2, hasPending: false, isRunning: false },
];
const routes = () => [
  { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items }) },
  {
    match: on('GET', /\/kb-1\/documents$/),
    respond: () => json({ items: [{ id: 'd1', title: 'Vacaciones', type: 'text', visibility: 'shared', indexed: true }] }),
  },
  {
    match: on('GET', /\/kb-2\/documents$/),
    respond: () => json({ items: [{ id: 'd2', title: 'Presupuesto vacaciones', type: 'text', visibility: 'shared', indexed: true }] }),
  },
  { match: on('GET', /\/session$/), respond: () => json({ turns: [], actions: [], pending: null, isRunning: false }) },
  { match: on('POST', /\/agent$/), respond: () => ndjson([{ status: 'Streaming', role: 'model', analysisChunk: 'Quince días.' }, { status: 'Done', role: 'system' }]) },
];

// The chat home reuses the studio home's prompt bar (@doctiling/ui PromptComposer):
// search finds bases and documents the person can read; ask opens the chosen base and sends.
describe('Chat home prompt bar', () => {
  it('search finds documents across bases and opens the picked one', async () => {
    setViewport('desktop');
    mockFetch(routes());
    renderChatApp();
    const home = await screen.findByTestId('desktop-empty');
    await userEvent.type(within(home).getByRole('textbox'), 'vacac');
    const results = await within(home).findByTestId('home-results');
    await waitFor(() => expect(within(results).getAllByRole('option')).toHaveLength(2));
    expect(results).toHaveTextContent('Presupuesto vacaciones');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(window.location.pathname).toBe('/es/chat/kb/kb-2/doc/d2'));
  });

  it('ask sends the question to the chosen base once, and drops it from the URL', async () => {
    setViewport('desktop');
    const { calls } = mockFetch(routes());
    renderChatApp();
    const home = await screen.findByTestId('desktop-empty');
    await userEvent.click(within(home).getByRole('tab', { name: 'Preguntar' }));
    await waitFor(() => expect(within(home).getByRole('combobox', { name: 'Base a la que preguntas' })).toHaveValue('kb-1'));
    await userEvent.selectOptions(within(home).getByRole('combobox', { name: 'Base a la que preguntas' }), 'kb-2');
    await userEvent.type(within(home).getByRole('textbox'), '¿Cuántos días?{Enter}');
    await waitFor(() => expect(window.location.pathname).toBe('/es/chat/kb/kb-2'));
    await waitFor(() => expect(calls.filter((c) => /\/kb-2\/agent$/.test(c.url))).toHaveLength(1));
    const body = JSON.parse(String(calls.find((c) => /\/agent$/.test(c.url))!.init.body));
    expect(body.query).toBe('¿Cuántos días?');
    expect(window.location.search).toBe('');
  });

  it('on a phone the welcome sits above the base list and the prompt bar is pinned under it', async () => {
    setViewport('mobile');
    mockFetch(routes());
    renderChatApp();
    expect(await screen.findByRole('button', { name: /Políticas/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Buscar bases de conocimiento y documentos…' })).toBeInTheDocument();
    expect(screen.queryByTestId('desktop-empty')).not.toBeInTheDocument();
    // The welcome's hero above the list; no showcase on a phone (as the studio home below lg).
    const intro = screen.getByTestId('welcome-intro');
    expect(within(intro).getByRole('heading', { level: 1, name: 'Pregunta a tus bases de conocimiento' })).toBeInTheDocument();
    expect(screen.queryByTestId('welcome-showcase')).not.toBeInTheDocument();
  });

  it('the share sheet (/share?text=&url=) opens Ask with the shared text and link, then cleans the URL', async () => {
    setViewport('desktop');
    window.history.replaceState(null, '', '/es/chat/share?title=Nota&text=Mira%20esto&url=https%3A%2F%2Fej.test%2Fa');
    mockFetch(routes());
    renderChatApp();
    const home = await screen.findByTestId('desktop-empty');
    expect(within(home).getByRole('tab', { name: 'Preguntar' })).toHaveAttribute('aria-selected', 'true');
    expect(within(home).getByRole('textbox')).toHaveValue('Mira esto\nhttps://ej.test/a');
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/es/chat/kb'));
  });

  it('a link shared inside the text is kept once', async () => {
    setViewport('desktop');
    window.history.replaceState(null, '', '/es/chat/share?text=Lee%20https%3A%2F%2Fej.test%2Fa&url=https%3A%2F%2Fej.test%2Fa');
    mockFetch(routes());
    renderChatApp();
    const home = await screen.findByTestId('desktop-empty');
    expect(within(home).getByRole('textbox')).toHaveValue('Lee https://ej.test/a');
  });

  it('the long-press shortcut ?mode=ask opens the home in Ask', async () => {
    setViewport('desktop');
    window.history.replaceState(null, '', '/es/chat/kb?mode=ask');
    mockFetch(routes());
    renderChatApp();
    const home = await screen.findByTestId('desktop-empty');
    expect(within(home).getByRole('tab', { name: 'Preguntar' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(window.location.search).toBe(''));
  });
});

// Badging API: the icon of the installed app counts the bases that wait for a confirmation.
describe('App badge', () => {
  const nav = navigator as Navigator;
  afterEach(() => {
    Reflect.deleteProperty(nav, 'setAppBadge');
    Reflect.deleteProperty(nav, 'clearAppBadge');
  });

  it('counts the bases with a pending confirmation, and clears when there are none', async () => {
    const set = vi.fn().mockResolvedValue(undefined);
    const clear = vi.fn().mockResolvedValue(undefined);
    Object.assign(nav, { setAppBadge: set, clearAppBadge: clear });
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: items.map((k, i) => ({ ...k, hasPending: i === 0 })) }) }]);
    const { unmount } = renderChatApp();
    await waitFor(() => expect(set).toHaveBeenCalledWith(1));
    unmount();
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items }) }]);
    renderChatApp();
    await waitFor(() => expect(clear).toHaveBeenCalled());
  });

  it('does nothing where the browser has no badge', async () => {
    mockFetch(routes());
    renderChatApp();
    expect(await screen.findByRole('button', { name: /Políticas/ })).toBeInTheDocument();
  });
});
