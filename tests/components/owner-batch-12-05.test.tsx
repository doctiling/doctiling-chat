// Owner 2026-12-05: edit a table from the chat, hide the desktop base list, and the base list stops saying
// "working on a request" once the turn is over.
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TableEditor } from '../../src/components/TableEditor';
import { Conversation } from '../../src/screens/Conversation';
import { resetRealtime } from '../../src/lib/realtime';
import { onKbsChanged } from '../../src/lib/kbs-changed';
import { stubEventSource } from '../helpers/event-source';
import { json, mockFetch, ndjson, on, renderApp, renderChatApp, sessionStore, setViewport } from '../helpers/render';

vi.mock('../../src/lib/push', () => ({ shouldOfferPush: vi.fn(async () => false), enablePush: vi.fn() }));

beforeEach(() => {
  stubEventSource();
  window.localStorage.clear();
});
afterEach(() => resetRealtime());

const TABLE = {
  title: 'Tareas',
  locked: false,
  columns: [
    { name: 'Tarea', type: 'text' },
    { name: 'Estado', type: 'category', options: ['Pendiente', 'Hecha'] },
  ],
  rows: [{ id: 'row_1', values: { Tarea: 'Comprar pan', Estado: 'Pendiente' } }],
};
const tableUrl = /\/documents\/t1\/table$/;

describe('TableEditor', () => {
  it('changes a cell, adds a row and removes a row after confirming', async () => {
    let current = structuredClone(TABLE);
    const { calls } = mockFetch([
      { match: on('GET', tableUrl), respond: () => json(current) },
      {
        match: on('POST', tableUrl),
        respond: (_u, init) => {
          const edit = JSON.parse(String(init.body));
          if (edit.kind === 'update') current.rows[0]!.values = { ...current.rows[0]!.values, ...edit.values };
          if (edit.kind === 'append') current.rows.push({ id: 'row_2', values: { Tarea: '', Estado: '', ...edit.values } });
          if (edit.kind === 'delete') current = { ...current, rows: current.rows.filter((r) => !edit.rowIds.includes(r.id)) };
          return json(current);
        },
      },
    ]);
    const user = userEvent.setup();
    renderApp(<TableEditor kbId="kb1" docId="t1" />);
    await screen.findByTestId('table-editor');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Estado, row 1' }), 'Hecha');
    await waitFor(() => expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'POST')!.init.body))).toEqual({ kind: 'update', rowId: 'row_1', values: { Estado: 'Hecha' } });

    await user.type(screen.getByRole('textbox', { name: 'New row: Tarea' }), 'Pagar luz');
    await user.click(screen.getByTestId('table-add-row'));
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    const posts = calls.filter((c) => c.init.method === 'POST').map((c) => JSON.parse(String(c.init.body)));
    expect(posts[1]).toEqual({ kind: 'append', values: { Tarea: 'Pagar luz' } });

    await user.click(screen.getAllByTestId('table-row-delete')[1]!);
    await user.click(screen.getByTestId('table-row-delete-yes'));
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
  });

  it('a locked table is read, not edited', async () => {
    mockFetch([{ match: on('GET', tableUrl), respond: () => json({ ...TABLE, locked: true }) }]);
    renderApp(<TableEditor kbId="kb1" docId="t1" />);
    expect(await screen.findByTestId('table-locked')).toBeInTheDocument();
    expect(screen.queryByTestId('table-add-row')).toBeNull();
    // On a phone a locked row reads as a card: values as text, no field.
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByTestId('table-row')).toHaveTextContent('Estado');
  });

  it('on a phone each row is a card with every column labelled; a new row is a form with an "Add row" button (owner 2026-12-06)', async () => {
    mockFetch([{ match: on('GET', tableUrl), respond: () => json(TABLE) }]);
    renderApp(<TableEditor kbId="kb1" docId="t1" />);
    const editor = await screen.findByTestId('table-editor');
    expect(editor).toHaveAttribute('data-layout', 'cards');
    expect(screen.queryByRole('table')).toBeNull();
    const row = screen.getByTestId('table-row');
    expect(row).toHaveTextContent('Row 1');
    expect(screen.getByTestId('table-add-row')).toBeDisabled();
  });

  it('an empty table says how to add the first row', async () => {
    mockFetch([{ match: on('GET', tableUrl), respond: () => json({ ...TABLE, rows: [] }) }]);
    renderApp(<TableEditor kbId="kb1" docId="t1" />);
    expect(await screen.findByTestId('table-empty')).toBeInTheDocument();
  });
});

describe('desktop base list', () => {
  const kbs = { match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [] }) };
  const me = { match: on('GET', '/api/chat/me'), respond: () => json({ email: 'ana@t.test', name: 'Ana', role: 'guest', tenant: { host: 'h', name: 'T' } }) };

  it('hides with the button at its right and comes back from the rail, remembered on the device', async () => {
    setViewport('desktop');
    window.history.replaceState(null, '', '/es/chat');
    mockFetch([kbs, me]);
    const user = userEvent.setup();
    const view = renderChatApp();
    await user.click(await screen.findByTestId('sidebar-hide'));
    expect(screen.getByTestId('sidebar-rail')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-hide')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('doctiling-chat:prefs')!).sidebarCollapsed).toBe(true);
    view.unmount();
    renderChatApp();
    await user.click(await screen.findByTestId('sidebar-show'));
    expect(await screen.findByTestId('sidebar-hide')).toBeInTheDocument();
  });
});

describe('end of a turn', () => {
  it('asks the base list again once the answer finished, so "working on a request" clears', async () => {
    const store = sessionStore();
    mockFetch([
      store.route(),
      {
        match: on('POST', /\/agent$/),
        respond: () => {
          store.append({ id: 'u1', role: 'user', content: 'crear una lista' }, { id: 'a1', role: 'agent', content: 'Listo' });
          return ndjson([{ status: 'Streaming', role: 'model', analysisChunk: 'Listo' }, { status: 'Done', role: 'system' }]);
        },
      },
    ]);
    const changed = vi.fn();
    const off = onKbsChanged(changed);
    renderApp(<Conversation kbId="kb-pol" />);
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox'), 'crear una lista');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getAllByText('Listo').length).toBeGreaterThan(0));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    off();
  });
});
