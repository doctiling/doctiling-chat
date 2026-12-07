import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SourceSheet } from '../../src/screens/SourceSheet';
import { Conversation } from '../../src/screens/Conversation';
import { json, mockFetch, on, renderApp } from '../helpers/render';

// T067 — bottom sheet with the reading markdown of GET …/documents/:docId; 403 → permission notice. [TS-412, TS-433]
describe('SourceSheet (T067)', () => {

  it('renders the document in reading mode (markdown, table) with its type', async () => {
    mockFetch([
      {
        match: on('GET', /\/documents\/d1$/),
        respond: () => json({ id: 'd1', title: 'Vacation policy', type: 'database', markdown: '# Days\n\n| Role | Days |\n|---|---|\n| Staff | 15 |', updatedAt: Date.UTC(2026, 0, 2) }),
      },
    ]);
    renderApp(<SourceSheet kbId="kb-pol" docId="d1" onClose={() => {}} />);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog).toHaveTextContent('Vacation policy'));
    expect(dialog).toHaveTextContent('Table');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Days' })).toBeInTheDocument();
  });

  // QA 2026-12-07 (C7, C11): a cited block is found and marked; a document with no text says so.
  it('opens on the cited block and marks it', async () => {
    window.history.replaceState(null, '', '/kb/kb-pol/doc/d2#block-2');
    mockFetch([
      {
        match: on('GET', /\/documents\/d2$/),
        respond: () => json({ id: 'd2', title: 'Policy', type: 'text', markdown: 'Uno\n\nDos\n\nTres', blocks: ['Uno', 'Dos', 'Tres'], updatedAt: 1 }),
      },
    ]);
    renderApp(<SourceSheet kbId="kb-pol" docId="d2" onClose={() => {}} />);
    const cited = await waitFor(() => {
      const el = document.querySelector('[data-cite="block-2"]');
      expect(el).not.toBeNull();
      expect(el).toHaveAttribute('data-cited', 'true');
      return el!;
    });
    expect(cited).toHaveTextContent('Dos');
    expect(document.querySelector('[data-cite="block-1"]')).not.toHaveAttribute('data-cited');
    window.history.replaceState(null, '', '/');
  });

  it('a document with no content says so instead of a blank panel', async () => {
    mockFetch([{ match: on('GET', /\/documents\/d3$/), respond: () => json({ id: 'd3', title: 'Notas', type: 'text', markdown: '', updatedAt: 1 }) }]);
    renderApp(<SourceSheet kbId="kb-pol" docId="d3" onClose={() => {}} />, { language: 'es' });
    expect(await screen.findByTestId('source-empty')).toHaveTextContent('todavía no tiene contenido');
  });

  it('403 → permission notice (TS-412)', async () => {
    mockFetch([{ match: on('GET', /\/documents\/private$/), respond: () => json({ error: 'forbidden', messageKey: 'x' }, 403) }]);
    renderApp(<SourceSheet kbId="kb-pol" docId="private" onClose={() => {}} />, { language: 'es' });
    expect(await screen.findByTestId('source-error')).toHaveTextContent('No tienes permiso para leer este documento.');
  });

  it('404 → not-found notice and closing calls onClose', async () => {
    mockFetch([{ match: on('GET', /\/documents\/gone$/), respond: () => json({ error: 'not_found' }, 404) }]);
    const onClose = vi.fn();
    renderApp(<SourceSheet kbId="kb-pol" docId="gone" onClose={onClose} />);
    expect(await screen.findByTestId('source-error')).toHaveTextContent(/not in the knowledge base any more/i);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('tapping a citation in the conversation opens the sheet without leaving the screen (TS-433)', async () => {
    mockFetch([
      { match: on('GET', /\/session$/), respond: () => json({ turns: [{ id: 'a1', role: 'agent', content: 'See doc:d9 "Policy".' }], actions: [], pending: null, isRunning: false }) },
      { match: on('GET', /\/documents\/d9$/), respond: () => json({ id: 'd9', title: 'Policy', type: 'text', markdown: 'Body of the policy.', updatedAt: 1 }) },
    ]);
    const { rerender } = renderApp(<Conversation kbId="kb-pol" />);
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Policy' }));
    expect(window.location.pathname).toBe('/es/chat/kb/kb-pol/doc/d9');
    // The router passes docId down; emulate it.
    rerender(
      <Conversation kbId="kb-pol" docId="d9" />,
    );
    expect(await screen.findByText('Body of the policy.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
