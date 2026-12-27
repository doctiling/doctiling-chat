import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isDoctilingApp } from '../../src/lib/install';
import { empty, json, mockFetch, ndjson, on, renderChatApp, sessionStore } from '../helpers/render';

// The user agent of the app's web view: the platform's own, with the app's name at the END (react-native-webview).
const APP_UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 DoctilingApp/0.6.1';

const ITEMS = [
  { id: 'kb-1', name: 'Manual', description: null, role: 'owner', documentCount: 7, updatedAt: 0, hasPending: false, isRunning: false },
  { id: 'kb-2', name: 'Contratos', description: null, role: 'reader', documentCount: 1, updatedAt: 0, hasPending: false, isRunning: false },
];
const AT = '2026-12-20T10:00:00Z';
const TURNS = [
  { id: 'u1', role: 'user', content: '¿Qué cubre?', timestamp: AT },
  {
    id: 'a1',
    role: 'agent',
    content: 'Cubre defectos.\n\n<followups>\n→ ¿Y el transporte?\n</followups>',
    timestamp: AT,
    activity: [{ toolName: 's', labelKey: 'x.searching', sources: [{ id: 'd1', title: 'Garantía' }] }],
  },
];

function serve(turns: unknown[] = TURNS) {
  const store = sessionStore(turns, { access: { role: 'owner', canWrite: true } });
  return mockFetch([
    { match: on('GET', '/api/chat/me'), respond: () => json({ email: 'ana@x.co', name: 'Ana Pérez', role: 'admin', tenant: { host: 'x', name: 'X' } }) },
    { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: ITEMS }) },
    { match: on('GET', /\/documents$/), respond: () => json({ items: [{ id: 'd1', title: 'Garantía', type: 'text', visibility: 'shared', indexed: true }] }) },
    store.route(),
    { match: on('POST', /\/agent$/), respond: () => ndjson([{ status: 'Done' }]) },
    { match: on('POST', /\/session\/clear$/), respond: () => empty() },
  ]);
}

const open = (path: string) => {
  window.history.replaceState(null, '', path);
  window.localStorage.setItem('doctiling-chat:prefs', JSON.stringify({ toursDone: ['home', 'conversation'] }));
  return renderChatApp();
};
const bodies = (calls: ReturnType<typeof serve>['calls']) =>
  calls.filter((c) => /\/agent$/.test(c.url)).map((c) => JSON.parse(String(c.init.body)) as { query: string });

beforeEach(() => {
  document.documentElement.removeAttribute('data-native');
});

describe('outside the mobile app', () => {
  it('keeps the web chat', async () => {
    serve();
    open('/es/chat/kb/kb-1');
    expect(await screen.findByText('Agente')).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute('data-native');
    expect(screen.getByRole('button', { name: 'Limpiar conversación' })).toBeInTheDocument();
    expect(screen.queryByTestId('composer-options')).toBeNull();
  });
});

describe('inside the mobile app', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(APP_UA);
  });

  it('knows the app by its name at the end of the user agent', () => {
    expect(isDoctilingApp(APP_UA)).toBe(true);
    expect(isDoctilingApp(APP_UA.replace(/ DoctilingApp.*/, ''))).toBe(false);
    expect(isDoctilingApp('Mozilla/5.0 NotDoctilingApp/1')).toBe(false);
  });

  it('draws the conversation like the app: day line, no role labels, folded sources', async () => {
    serve();
    open('/es/chat/kb/kb-1');
    expect(await screen.findByText('Cubre defectos.')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-native');
    expect(screen.getAllByTestId('day-line')).toHaveLength(1);
    expect(screen.queryByText('Agente')).toBeNull();
    expect(screen.queryByText('Garantía')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Fuentes (1)' }));
    await userEvent.click(screen.getByRole('button', { name: /Garantía/ }));
    expect(window.location.pathname).toBe('/es/chat/kb/kb-1/doc/d1');
  });

  it('answers a turn with its quote in front, and drops the quote once sent', async () => {
    const { calls } = serve();
    open('/es/chat/kb/kb-1');
    await screen.findByText('Cubre defectos.');
    await userEvent.click(screen.getAllByRole('button', { name: 'Responder' })[1]!);
    expect(within(screen.getByTestId('reply-bar')).getByText('Cubre defectos.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox'), 'más');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(bodies(calls)).toEqual([expect.objectContaining({ query: '> Cubre defectos.\n\nmás' })]));
    expect(screen.queryByTestId('reply-bar')).toBeNull();
  });

  it('sends a first question from the empty chat', async () => {
    const { calls } = serve([]);
    open('/es/chat/kb/kb-1');
    await userEvent.click(await screen.findByRole('button', { name: '¿De qué trata esta base?' }));
    await waitFor(() => expect(bodies(calls)[0]?.query).toBe('¿De qué trata esta base?'));
  });

  it('keeps clearing and mentions behind the +', async () => {
    serve();
    open('/es/chat/kb/kb-1');
    await screen.findByText('Cubre defectos.');
    expect(screen.queryByRole('button', { name: 'Limpiar conversación' })).toBeNull();
    await userEvent.click(screen.getByTestId('composer-options'));
    await userEvent.click(screen.getByTestId('option-mention'));
    expect(await screen.findByTestId('mention-picker')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('composer-options'));
    await userEvent.click(screen.getByTestId('option-clear'));
    expect(await screen.findByTestId('clear-confirm')).toBeInTheDocument();
  });

  it('closes an open sheet with back, and leaves the conversation only after it', async () => {
    serve();
    window.history.pushState(null, '', '/es/chat');
    window.history.pushState(null, '', '/es/chat/kb/kb-1');
    open('/es/chat/kb/kb-1');
    await screen.findByText('Cubre defectos.');
    await userEvent.click(screen.getByTestId('composer-options'));
    await waitFor(() => expect(window.history.state).toEqual({ sheet: true }));
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByTestId('option-mention')).toBeNull());
    expect(window.location.pathname).toBe('/es/chat/kb/kb-1');
    // Closed by hand it gives its entry back; the sheet that follows another keeps one entry in all.
    await userEvent.click(screen.getByTestId('composer-options'));
    await waitFor(() => expect(window.history.state).toEqual({ sheet: true }));
    const entries = window.history.length;
    await userEvent.click(screen.getByTestId('option-clear'));
    await screen.findByTestId('clear-confirm');
    expect(window.history.length).toBe(entries);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(window.history.state).toBeNull());
    act(() => window.history.back());
    await waitFor(() => expect(window.location.pathname).toBe('/es/chat'));
  });

  it('says it when the text could not be copied', async () => {
    serve();
    open('/es/chat/kb/kb-1');
    await screen.findByText('Cubre defectos.');
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(await screen.findByText('No se pudo copiar.')).toBeInTheDocument();
    write.mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(await screen.findByText('Copiado al portapapeles')).toBeInTheDocument();
  });

  it('greets, filters by access and opens a base from its card', async () => {
    serve();
    open('/es/chat');
    expect(await screen.findByText(/, Ana$/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Solo lectura' }));
    expect(screen.queryByText('Manual')).toBeNull();
    await userEvent.click(screen.getByText('Contratos'));
    expect(window.location.pathname).toBe('/es/chat/kb/kb-2');
  });

  it('searches documents and hands the text to a base as a question', async () => {
    const { calls } = serve([]);
    open('/es/chat');
    await userEvent.type(await screen.findByRole('textbox'), 'garan');
    expect((await screen.findAllByText('Garantía')).length).toBeGreaterThan(0);
    await act(async () => {
      await userEvent.click(screen.getByTestId('home-ask'));
    });
    await waitFor(() => expect(bodies(calls)[0]?.query).toBe('garan'));
  });
});
