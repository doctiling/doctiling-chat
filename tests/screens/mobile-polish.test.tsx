import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IconButton } from '../../src/components/IconButton';
import { newKnowledgeBaseHref } from '../../src/components/NewKnowledgeBaseSheet';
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

  it('"New base" hands the name over to the studio create dialog (/kb?new=)', () => {
    expect(newKnowledgeBaseHref('/es/kb', '  Políticas RR. HH. ')).toBe('/es/kb?new=Pol%C3%ADticas%20RR.%20HH.');
    expect(newKnowledgeBaseHref('/es/kb?x=1', 'A')).toBe('/es/kb?x=1&new=A');
  });

  it('the base list offers "New base", which asks for a name before leaving', async () => {
    setViewport('mobile');
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [kb] }) }]);
    renderApp(<KnowledgeBases />, { language: 'es' });
    await screen.findByRole('button', { name: /Políticas/ });
    fireEvent.click(screen.getByTestId('new-kb'));
    const submit = await screen.findByRole('button', { name: /Continuar en el estudio/ });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Ventas' } });
    expect(submit).toBeEnabled();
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
