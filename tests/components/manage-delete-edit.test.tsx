// Web spec 045 FR-011 amendment 2026-12-05: delete a base (owner, double confirmation), delete and edit a document,
// empty the inbox, create a base from a search that matched nothing.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteKnowledgeBaseSheet } from '../../src/components/DeleteKnowledgeBaseSheet';
import { DocumentEditor } from '../../src/components/DocumentEditor';
import { HomeComposer } from '../../src/components/HomeComposer';
import { InboxButton } from '../../src/components/Inbox';
import { resetRealtime } from '../../src/lib/realtime';
import { SourceSheet } from '../../src/screens/SourceSheet';
import { RenderEditorProvider, type ChatEditorProps } from '../../src/lib/render-editor';
import { stubEventSource } from '../helpers/event-source';
import { json, mockFetch, on, renderApp } from '../helpers/render';

vi.mock('../../src/lib/push', () => ({
  shouldOfferPush: vi.fn(async () => false),
  enablePush: vi.fn(),
  pushIsOn: vi.fn(async () => false),
  disablePush: vi.fn(),
}));

beforeEach(() => {
  stubEventSource();
  window.history.replaceState(null, '', '/es/chat/kb/kb1');
});
afterEach(() => resetRealtime());

describe('DeleteKnowledgeBaseSheet', () => {
  it('warns first, then asks for the exact name before deleting, and leaves for the base list', async () => {
    const { calls } = mockFetch([{ match: on('DELETE', '/api/chat/knowledge-bases/kb1'), respond: () => json({ ok: true, retentionDays: 15 }) }]);
    const user = userEvent.setup();
    renderApp(<DeleteKnowledgeBaseSheet kbId="kb1" kbName="Recetario" open onOpenChange={() => {}} />);
    expect(screen.getByTestId('delete-kb-warning')).toHaveTextContent('trash');
    await user.click(screen.getByTestId('delete-kb-continue'));
    const confirm = screen.getByTestId('delete-kb-confirm');
    expect(confirm).toBeDisabled();
    await user.type(screen.getByTestId('delete-kb-name'), 'Recetari');
    expect(confirm).toBeDisabled();
    await user.type(screen.getByTestId('delete-kb-name'), 'o');
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1));
    await waitFor(() => expect(window.location.pathname).toBe('/es/chat/kb'));
    expect(await screen.findByText(/restore it from the studio for 15 days/)).toBeInTheDocument();
  });

  it('shows the server refusal and stays', async () => {
    mockFetch([{ match: on('DELETE', '/api/chat/knowledge-bases/kb1'), respond: () => json({ error: 'forbidden_owner' }, 403) }]);
    const user = userEvent.setup();
    renderApp(<DeleteKnowledgeBaseSheet kbId="kb1" kbName="R" open onOpenChange={() => {}} />, { language: 'es' });
    await user.click(screen.getByTestId('delete-kb-continue'));
    await user.type(screen.getByTestId('delete-kb-name'), 'R');
    await user.click(screen.getByTestId('delete-kb-confirm'));
    expect(await screen.findByText('Solo el dueño de esta base puede eliminarla.')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/es/chat/kb/kb1');
  });
});

const doc = { id: 'd1', title: 'Pan', type: 'text', markdown: '# Pan', updatedAt: null };

describe('SourceSheet — edit and delete', () => {
  it('offers neither to a reader', async () => {
    mockFetch([{ match: on('GET', /\/documents\/d1$/), respond: () => json(doc) }]);
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={() => {}} />);
    await screen.findByRole('heading', { name: 'Pan', level: 1 });
    expect(screen.queryByTestId('source-edit')).toBeNull();
    expect(screen.queryByTestId('source-delete')).toBeNull();
  });

  it('deletes after a confirmation and closes', async () => {
    const { calls } = mockFetch([
      { match: on('GET', /\/documents\/d1$/), respond: () => json(doc) },
      { match: on('DELETE', /\/documents\/d1$/), respond: () => json({ ok: true, retentionDays: 15 }) },
    ]);
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={onClose} canWrite />);
    await user.click(await screen.findByTestId('source-delete'));
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(false);
    await user.click(screen.getByTestId('source-delete-yes'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1);
  });

  it('offers edit for a text or a table document, not a graph', async () => {
    mockFetch([{ match: on('GET', /\/documents\/d1$/), respond: () => json({ ...doc, type: 'graph' }) }]);
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={() => {}} canWrite />);
    await screen.findByTestId('source-delete');
    expect(screen.queryByTestId('source-edit')).toBeNull();
  });

  it('[TS-479] a table reads as a table and the pencil opens the editor full screen (owner 2026-12-06)', async () => {
    const table = { title: 'Tareas', locked: false, columns: [{ name: 'Tarea', type: 'text' }], rows: [{ id: 'r1', values: { Tarea: 'Pan' } }] };
    mockFetch([
      { match: on('GET', /\/documents\/d1$/), respond: () => json({ ...doc, type: 'database', markdown: '| Tarea |\n|---|\n| Pan |' }) },
      { match: on('GET', /\/documents\/d1\/table$/), respond: () => json(table) },
    ]);
    const user = userEvent.setup();
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={() => {}} canWrite />);
    // The reader shows the table without fields (cards on a phone).
    const reader = await screen.findByTestId('table-editor');
    expect(await within(reader).findByText('Pan')).toBeInTheDocument();
    expect(within(reader).queryByRole('textbox')).toBeNull();
    await user.click(screen.getByTestId('source-edit'));
    const window_ = await screen.findByTestId('table-editor-window');
    expect(await within(window_).findByRole('textbox', { name: 'Tarea, row 1' })).toHaveValue('Pan');
    expect(window_).toHaveFocus(); // not "Close", whose tooltip covered the table
    expect(window_).toHaveTextContent('Pan'); // the document's title
  });
});

const markdownMode = async () => {
  fireEvent.click(await screen.findByTestId('editor-mode'));
  return screen.getByTestId('editor-text');
};

describe('editor windows over the document sheet (phone)', () => {
  // Owner report 2026-12-06: on a phone nothing scrolled inside the editor. The sheet underneath kept its scroll lock,
  // which cancels a scroll outside its own panel; each window now brings its own overlay, and with it its own lock.
  it('a scroll inside the text editor is not cancelled', async () => {
    mockFetch([
      { match: on('GET', /\/documents\/d1$/), respond: () => json(doc) },
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: 'A', version: 'v1', blocks: ['A'] }) },
    ]);
    const user = userEvent.setup();
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={() => {}} canWrite />);
    await user.click(await screen.findByTestId('source-edit'));
    await screen.findByTestId('editor-block');
    const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    screen.getByTestId('block-view').dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false); // red before the fix: the sheet's lock cancelled it
  });

  it('a scroll inside the table editor is not cancelled', async () => {
    const table = { title: 'Tareas', locked: false, columns: [{ name: 'Tarea', type: 'text' }], rows: [{ id: 'r1', values: { Tarea: 'Pan' } }] };
    mockFetch([
      { match: on('GET', /\/documents\/d1$/), respond: () => json({ ...doc, type: 'database' }) },
      { match: on('GET', /\/documents\/d1\/table$/), respond: () => json(table) },
    ]);
    const user = userEvent.setup();
    renderApp(<SourceSheet kbId="kb1" docId="d1" onClose={() => {}} canWrite />);
    await user.click(await screen.findByTestId('source-edit'));
    const window_ = await screen.findByTestId('table-editor-window');
    const field = await within(window_).findByRole('textbox', { name: 'Tarea, row 1' });
    const wheel = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    field.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
  });
});

describe('DocumentEditor', () => {
  it('[TS-478] shows the blocks the server keeps; a tapped block becomes a field and the save sends the joined text (owner 2026-12-06)', async () => {
    const { calls } = mockFetch([
      {
        match: on('GET', /\/documents\/d1\/content$/),
        respond: () => json({ title: 'Pan', markdown: '## Masa\n\nHarina.\n\n## Horno\n\n200 grados.', version: 'v1', blocks: ['## Masa\n\nHarina.', '## Horno\n\n200 grados.'] }),
      },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ version: 'v2', blocks: 3, changed: 2 }) },
    ]);
    const onSaved = vi.fn();
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={() => {}} onSaved={onSaved} />);
    const blocks = await screen.findAllByTestId('editor-block');
    expect(blocks).toHaveLength(2);
    expect(screen.queryByTestId('editor-text')).toBeNull(); // no raw Markdown wall
    expect(screen.getByTestId('editor-save')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Edit block 2' }));
    const field = await screen.findByTestId('block-text');
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue('## Horno\n\n200 grados.');
    // Phone (owner 2026-12-06): the field stops at half the screen and scrolls inside; its actions sit above it.
    expect(field.className).toMatch(/max-h-\[50dvh\].*overflow-y-auto/);
    expect(screen.getByTestId('block-done').compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(field, { target: { value: '## Horno\n\n180 grados.' } });
    fireEvent.click(screen.getByTestId('block-done'));
    // A new block after the first one.
    fireEvent.click(screen.getAllByTestId('block-add')[0]!);
    fireEvent.change(await screen.findByTestId('block-text'), { target: { value: 'Sal al gusto.' } });
    fireEvent.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const put = calls.find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body)).markdown).toBe('## Masa\n\nHarina.\n\nSal al gusto.\n\n## Horno\n\n180 grados.');
  });

  it('[TS-482] with the host editor a tapped block is edited with it, in the chat language; the save sends what it wrote (owner 2026-12-06)', async () => {
    const { calls } = mockFetch([
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: 'A\n\nB', version: 'v1', blocks: ['A', 'B'] }) },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ version: 'v2', blocks: 2, changed: 1 }) },
    ]);
    const seen: ChatEditorProps[] = [];
    // Stands in for the studio's editor: the host lends it, the chat never imports it.
    const hostEditor = (p: ChatEditorProps) => {
      seen.push(p);
      return (
        <button type="button" data-testid="host-editor" onClick={() => p.onChange('**B** en negrita')}>
          {p.value}
        </button>
      );
    };
    renderApp(
      <RenderEditorProvider value={hostEditor}>
        <DocumentEditor kbId="kb1" docId="d1" open onOpenChange={() => {}} />
      </RenderEditorProvider>,
      { language: 'es' },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Editar el bloque 2' }));
    const host = await screen.findByTestId('host-editor');
    expect(screen.queryByTestId('block-text')).toBeNull(); // no raw Markdown field
    expect(seen.at(-1)).toMatchObject({ value: 'B', language: 'es', label: 'Texto del bloque 2' });
    fireEvent.click(host);
    fireEvent.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'PUT')!.init.body)).markdown).toBe('A\n\n**B** en negrita');
  });

  it('removes a block', async () => {
    const { calls } = mockFetch([
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: 'A\n\nB', version: 'v1', blocks: ['A', 'B'] }) },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ version: 'v2', blocks: 1, changed: 0 }) },
    ]);
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit block 1' }));
    fireEvent.click(screen.getByTestId('block-remove'));
    expect(screen.getAllByTestId('editor-block')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'PUT')!.init.body)).markdown).toBe('B');
  });

  it('the whole Markdown is one tap away and saves it with the version it read', async () => {
    const { calls } = mockFetch([
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: '# Pan', version: 'v1' }) },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ version: 'v2', blocks: 1, changed: 1 }) },
    ]);
    const onOpenChange = vi.fn();
    const onSaved = vi.fn();
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={onOpenChange} onSaved={onSaved} />);
    const text = await markdownMode();
    await waitFor(() => expect(text).toHaveFocus()); // the cursor is in the text, not on "Close"
    expect(screen.getByTestId('editor-save')).toBeDisabled();
    fireEvent.change(text, { target: { value: '# Pan\n\nCon sal.' } });
    fireEvent.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const put = calls.find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body))).toEqual({ markdown: '# Pan\n\nCon sal.', version: 'v1', autoIndex: true });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('honours the shared "index automatically" preference and remembers a change', async () => {
    window.localStorage.setItem('doctiling:upload-auto-index', 'false');
    const { calls } = mockFetch([
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: '# Pan', version: 'v1' }) },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ version: 'v2', blocks: 1, changed: 1, indexing: 'deferred' }) },
    ]);
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={() => {}} />);
    const text = await markdownMode();
    const toggle = screen.getByTestId('editor-auto-index');
    expect(toggle).not.toBeChecked();
    fireEvent.change(text, { target: { value: '# Pan\n\nCon sal.' } });
    fireEvent.click(screen.getByTestId('editor-save'));
    expect(await screen.findByText('Changes saved. They are pending indexing.')).toBeInTheDocument();
    const put = calls.find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body)).autoIndex).toBe(false);
    fireEvent.click(toggle);
    expect(window.localStorage.getItem('doctiling:upload-auto-index')).toBe('true');
    window.localStorage.removeItem('doctiling:upload-auto-index');
  });

  it('a conflict keeps the text and offers to reload', async () => {
    mockFetch([
      { match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: '# Pan', version: 'v1' }) },
      { match: on('PUT', /\/documents\/d1\/content$/), respond: () => json({ error: 'conflict' }, 409) },
    ]);
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={() => {}} />);
    fireEvent.change(await markdownMode(), { target: { value: 'mío' } });
    fireEvent.click(screen.getByTestId('editor-save'));
    expect(await screen.findByTestId('editor-error')).toHaveTextContent(/changed while you were editing/);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(screen.getByTestId('editor-text')).toHaveValue('mío');
  });

  it('closing with unsaved changes asks first', async () => {
    mockFetch([{ match: on('GET', /\/documents\/d1\/content$/), respond: () => json({ title: 'Pan', markdown: '# Pan', version: 'v1' }) }]);
    const onOpenChange = vi.fn();
    renderApp(<DocumentEditor kbId="kb1" docId="d1" open onOpenChange={onOpenChange} />);
    fireEvent.change(await markdownMode(), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('editor-discard-yes'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('InboxButton — delete all', () => {
  it('empties the inbox after a confirmation', async () => {
    const item = { id: 'n1', kind: 'agent.alert', titleKey: 't', params: { title: 'Hola' }, links: [], knowledgeBaseId: null, createdAt: new Date().toISOString(), read: true };
    const { calls } = mockFetch([
      { match: on('GET', '/api/chat/me/notifications'), respond: () => json({ items: [item], unread: 0 }) },
      { match: on('POST', '/api/chat/me/notifications'), respond: () => json({ unread: 0 }) },
    ]);
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    fireEvent.click(await screen.findByTestId('inbox-clear-all'));
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByTestId('inbox-clear-yes'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'POST')!.init.body))).toEqual({ action: 'dismiss', all: true });
    expect(await screen.findByText('Nothing new.')).toBeInTheDocument();
  });
});

describe('HomeComposer — create from a search', () => {
  it('offers to create a base named as the search when nothing matches', async () => {
    mockFetch([{ match: on('GET', /\/documents$/), respond: () => json({ items: [] }) }]);
    renderApp(<HomeComposer items={[{ id: 'kb1', name: 'Recetario', description: null, role: 'owner', documentCount: 0, updatedAt: 0, hasPending: false, isRunning: false }]} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'habla' } });
    fireEvent.click(await screen.findByTestId('home-create-kb'));
    const form = await screen.findByTestId('new-kb-form');
    expect(form.querySelector('input')).toHaveValue('habla');
  });
});
