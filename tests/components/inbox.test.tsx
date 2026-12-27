import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InboxButton } from '../../src/components/Inbox';
import { resetRealtime } from '../../src/lib/realtime';
import { stubEventSource } from '../helpers/event-source';
import { json, mockFetch, on, renderApp } from '../helpers/render';

const push = vi.hoisted(() => ({
  offer: vi.fn(async () => false),
  enable: vi.fn(async () => 'enabled'),
  on: vi.fn(async () => false),
  disable: vi.fn(async () => true),
}));
vi.mock('../../src/lib/push', () => ({ shouldOfferPush: push.offer, enablePush: push.enable, pushIsOn: push.on, disablePush: push.disable }));

const alert = {
  id: 'a1',
  kind: 'agent.alert',
  titleKey: 'notifications.agentAlert.title',
  params: { title: 'Contracts expire this week', message: 'Acme and Beta expire on Friday.', action: 'Review contracts' },
  links: [{ kind: 'document', id: 'd9', knowledgeBaseId: 'kb1', title: 'Contracts' }],
  knowledgeBaseId: 'kb1',
  createdAt: '2026-12-05T10:00:00.000Z',
  read: false,
};
const job = {
  id: 'j1',
  kind: 'job.completed',
  titleKey: 'notifications.job.completed',
  params: { jobName: 'Weekly digest', count: 0 },
  links: [{ kind: 'run', id: 'r1', knowledgeBaseId: 'kb1' }],
  knowledgeBaseId: 'kb1',
  createdAt: '2026-12-05T09:00:00.000Z',
  read: true,
};

let es: ReturnType<typeof stubEventSource>;
beforeEach(() => {
  es = stubEventSource();
  push.offer.mockResolvedValue(false);
  push.on.mockResolvedValue(false);
  push.disable.mockResolvedValue(true);
  window.history.replaceState(null, '', '/es/chat/kb');
});
afterEach(() => resetRealtime());

function routes(items: { read: boolean }[] = [alert, job]) {
  return mockFetch([
    { match: on('GET', '/api/chat/me/notifications'), respond: () => json({ items, unread: items.filter((n) => !n.read).length }) },
    { match: on('POST', '/api/chat/me/notifications'), respond: () => json({ unread: 0 }) },
  ]);
}

describe('InboxButton (web spec 095)', () => {
  it('shows the unread count from the stream without loading the list', async () => {
    const { calls } = routes();
    renderApp(<InboxButton />);
    expect(es.last().url).toBe('https://studio.tenant.test/api/realtime');
    act(() => es.last().emit('hello', { unread: 3 }));
    expect(await screen.findByRole('button', { name: 'Notifications (3 unread)' })).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('lists alerts with their message and action, and other notifications with the chat copy', async () => {
    routes();
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    expect(await screen.findByText('Contracts expire this week')).toBeInTheDocument();
    expect(screen.getByText('Acme and Beta expire on Friday.')).toBeInTheDocument();
    expect(screen.getByText('Weekly digest finished')).toBeInTheDocument();
    expect(screen.getAllByTestId('inbox-item')).toHaveLength(2);
  });

  it('a credit notice offers its button in the browser, and not inside the mobile app, where plans do not open', async () => {
    const credit = {
      ...job,
      id: 'c1',
      kind: 'limit.reached',
      titleKey: 'notifications.limits.aiCreditReached',
      params: {},
      links: [{ kind: 'settings', id: 'plan' }],
    };
    routes([credit]);
    const browser = renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    expect(await screen.findByTestId('inbox-item-action')).toBeInTheDocument();
    browser.unmount();

    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DoctilingApp/0.6.0');
    routes([credit]);
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    expect(await screen.findByTestId('inbox-item')).toBeInTheDocument();
    expect(screen.queryByTestId('inbox-item-action')).toBeNull();
    ua.mockRestore();
  });

  it('the action marks it read and opens the document in the chat', async () => {
    const { calls } = routes();
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    fireEvent.click(await screen.findByRole('button', { name: 'Review contracts' }));
    expect(window.location.pathname).toBe('/es/chat/kb/kb1/doc/d9');
    const post = calls.find((c) => c.init.method === 'POST');
    expect(JSON.parse(String(post?.init.body))).toEqual({ action: 'read', ids: ['a1'] });
  });

  it('a run opens the base conversation; removing an item dismisses it', async () => {
    const { calls } = routes();
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    await screen.findByText('Weekly digest finished');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove from notifications' })[0]!);
    await waitFor(() => expect(screen.getAllByTestId('inbox-item')).toHaveLength(1));
    expect(JSON.parse(String(calls.find((c) => c.init.method === 'POST')?.init.body))).toEqual({ action: 'dismiss', ids: ['a1'] });
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(window.location.pathname).toBe('/es/chat/kb/kb1');
  });

  it('reloads when a notification signal arrives', async () => {
    const { calls } = routes();
    renderApp(<InboxButton />);
    act(() => es.last().signal({ kind: 'notification', email: 'ana@tenant.test', unread: 1 }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Notifications (1 unread)' })).toBeInTheDocument();
  });

  it('offers push on this device and turns it on', async () => {
    routes([]);
    push.offer.mockResolvedValue(true);
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on notifications on this device' }));
    await waitFor(() => expect(push.enable).toHaveBeenCalled());
    expect(await screen.findByText('Notifications are on for this device.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn on notifications on this device' })).not.toBeInTheDocument();
  });

  // QA 2026-12-07: a device that was turned on had no way back.
  it('lets a subscribed device turn push off, and offers it again', async () => {
    routes([]);
    push.on.mockResolvedValue(true);
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    expect(await screen.findByTestId('inbox-push-on')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(push.disable).toHaveBeenCalled());
    expect(await screen.findByText('Notifications turned off on this device.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Turn on notifications on this device' })).toBeInTheDocument();
    expect(screen.queryByTestId('inbox-push-on')).not.toBeInTheDocument();
  });

  it('keeps the device on and says so when turning off fails', async () => {
    routes([]);
    push.on.mockResolvedValue(true);
    push.disable.mockResolvedValue(false);
    renderApp(<InboxButton />);
    fireEvent.click(screen.getByTestId('inbox-open'));
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));
    expect(await screen.findByText('Notifications could not be turned off on this device. Try again later.')).toBeInTheDocument();
    expect(screen.getByTestId('inbox-push-on')).toBeInTheDocument();
  });

  it('is not there in the public chat', () => {
    const { container } = renderApp(<InboxButton />, { host: { api: { realtimeUrl: () => '' } as never } });
    expect(container).toBeEmptyDOMElement();
  });

  it('what arrives after the chat opened shows up front with its action', async () => {
    const fresh = { ...alert, id: 'a2', createdAt: new Date(Date.now() + 1000).toISOString() };
    routes([fresh, job]);
    renderApp(<InboxButton />);
    act(() => es.last().signal({ kind: 'notification', email: 'ana@tenant.test', unread: 1 }));
    // Owner report 2026-12-06 (phone): title and message apart, the action a compact pill under them, a close in the corner.
    const toast = await screen.findByTestId('toast');
    expect(within(toast).getByText('Contracts expire this week')).toBeInTheDocument();
    expect(within(toast).getByText('Acme and Beta expire on Friday.')).toBeInTheDocument();
    expect(within(toast).getByTestId('toast-action')).toHaveTextContent('Review contracts');
    expect(within(toast).getByTestId('toast-close')).toBeInTheDocument();
    fireEvent.click(within(toast).getByTestId('toast-action'));
    expect(window.location.pathname).toBe('/es/chat/kb/kb1/doc/d9');
  });

  it('older notifications loaded later are not announced', async () => {
    routes();
    renderApp(<InboxButton />);
    act(() => es.last().signal({ kind: 'notification', email: 'ana@tenant.test', unread: 1 }));
    await screen.findByRole('button', { name: 'Notifications (1 unread)' });
    expect(screen.queryByText(/Acme and Beta expire on Friday/)).not.toBeInTheDocument();
  });
});
