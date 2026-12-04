import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IconButton } from '../../src/components/IconButton';
import { KnowledgeBases } from '../../src/screens/KnowledgeBases';
import { Settings } from '../../src/screens/Settings';
import { HOST, json, mockFetch, on, renderApp, setViewport } from '../helpers/render';

const me = { email: 'ana@tenant.test', name: 'Ana', role: 'admin', tenant: { host: 'studio.tenant.test', name: 'Tenant Co' } };
const kb = { id: 'kb1', name: 'Políticas', description: null, role: 'owner', documentCount: 2, hasPending: false, isRunning: false };

describe('mobile polish', () => {
  it('an IconButton with tooltip={false} keeps its accessible name and shows no tooltip on focus', async () => {
    renderApp(
      <IconButton label="Close" tooltip={false}>
        <svg aria-hidden="true" />
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Close' });
    act(() => button.focus());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('"New base" creates the base in the chat with a name and instructions, then opens it', async () => {
    setViewport('mobile');
    const { calls } = mockFetch([
      { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [kb] }) },
      { match: on('POST', '/api/chat/knowledge-bases'), respond: () => json({ knowledgeBase: { id: 'kb-new', name: 'Ventas' } }, 201) },
    ]);
    renderApp(<KnowledgeBases />, { language: 'es' });
    await screen.findByRole('button', { name: /Políticas/ });
    fireEvent.click(screen.getByTestId('new-kb'));
    const submit = await screen.findByRole('button', { name: 'Crear base' });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: ' Ventas ' } });
    fireEvent.change(screen.getByTestId('new-kb-system-prompt'), { target: { value: 'Responde corto.' } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(window.location.pathname).toBe(`${HOST.basePath}/kb/kb-new`));
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(JSON.parse(String(post.init.body))).toEqual({ name: 'Ventas', systemPrompt: 'Responde corto.' });
  });

  it('a refused creation says why and stays in the form', async () => {
    mockFetch([
      { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [kb] }) },
      { match: on('POST', '/api/chat/knowledge-bases'), respond: () => json({ error: 'limit_exceeded', messageKey: 'chatApi.errors.kbLimit' }, 402) },
    ]);
    renderApp(<KnowledgeBases />, { language: 'es' });
    await screen.findByRole('button', { name: /Políticas/ });
    fireEvent.click(screen.getByTestId('new-kb'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Nombre' }), { target: { value: 'Otra' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear base' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Llegaste al límite de bases de tu plan.');
  });

  it('the base list header is only the product mark; it leads to the chat home, never the studio', async () => {
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [kb] }) }]);
    renderApp(<KnowledgeBases />, { language: 'es' });
    await screen.findByRole('button', { name: /Políticas/ });
    const home = screen.getByRole('link', { name: 'Inicio del chat' });
    expect(home).toContainElement(screen.getByTestId('brand-mark'));
    expect(home.getAttribute('href')).toMatch(/\/kb$/);
    expect(screen.queryByText('Solo lo que te han compartido.')).not.toBeInTheDocument();
    fireEvent.click(home);
    expect(window.location.pathname).toMatch(/\/kb$/);
  });

  it('on a phone the prompt bar hint (keyboard shortcuts) is not shown', async () => {
    setViewport('mobile');
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [kb] }) }]);
    renderApp(<KnowledgeBases />, { language: 'es' });
    await screen.findByRole('button', { name: /Políticas/ });
    expect(screen.queryByText(/⌘K/)).not.toBeInTheDocument();
  });

  it('Settings has "Go to the studio" next to sign out, and install instructions when the browser offers no prompt', async () => {
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    renderApp(<Settings />);
    await screen.findByText('Ana · ana@tenant.test');
    expect(screen.getByTestId('go-to-studio')).toHaveAttribute('href', HOST.studioHref);
    expect(screen.getByTestId('install-manual')).toHaveTextContent(/Install the chat on this device/);
  });
});
