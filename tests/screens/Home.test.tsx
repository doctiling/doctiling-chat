import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
});
