import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SpeechProvider } from '../../src/lib/speech';
import { Settings, localeHref } from '../../src/screens/Settings';
import { HOST, json, mockFetch, on, renderApp, renderChatApp } from '../helpers/render';

const me = { email: 'ana@tenant.test', name: 'Ana', role: 'guest', tenant: { host: 'studio.tenant.test', name: 'Tenant Co' } };

// T068 — account from /me (no token limits), language = link to the other locale's basePath, version,
// sign out = a form POST to the studio's signOutHref (one session, signed out on the server). [TS-399, TS-434]
describe('Settings (T068)', () => {
  it('shows the account, organisation, role and version', async () => {
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    renderApp(<Settings />);
    expect(await screen.findByText('Ana · ana@tenant.test')).toBeInTheDocument();
    expect(screen.getByText(/Tenant Co \(studio.tenant.test\) · Guest/)).toBeInTheDocument();
    expect(screen.getByTestId('version')).toHaveTextContent(HOST.version);
    // The chat is its own system: "Go to the studio" is the only way out of it (owner 2026-12-03).
    expect(screen.getAllByRole('link', { name: /studio/i })).toHaveLength(1);
    expect(screen.getByTestId('go-to-studio')).toHaveAttribute('href', HOST.studioHref);
  });

  it('going to the studio is remembered as the choice, so the phone stops sending the person back to the chat', async () => {
    window.localStorage.clear();
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    renderApp(<Settings />);
    await screen.findByText('Ana · ana@tenant.test');
    const link = screen.getByTestId('go-to-studio');
    link.addEventListener('click', (e) => e.preventDefault()); // jsdom cannot navigate
    fireEvent.click(link);
    expect(JSON.parse(window.localStorage.getItem('doctiling-chat:prefs') ?? '{}').entry).toBe('studio');
  });

  it('the language toggle links to the same route under the other locale, the current one is not a link', async () => {
    window.history.replaceState(null, '', '/es/chat/settings');
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    renderApp(<Settings />, { language: 'es' });
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    const en = screen.getByTestId('language-en');
    expect(en).toHaveAttribute('href', '/en/chat/settings');
    expect(en).toHaveAttribute('hreflang', 'en');
    expect(screen.queryByTestId('language-es')).not.toBeInTheDocument();
    expect(screen.getByText('Español')).toHaveAttribute('aria-current', 'true');
  });

  it('localeHref swaps only the locale segment of basePath and keeps the sub-route', () => {
    expect(localeHref('/es/chat', '/es/chat/kb/x', 'en')).toBe('/en/chat/kb/x');
    expect(localeHref('/en/chat', '/en/chat', 'es')).toBe('/es/chat');
    expect(localeHref('/en/chat', '/en/chat', 'en')).toBeNull();
    expect(localeHref('/chat', '/chat/settings', 'en')).toBeNull();
  });

  it('Sign out posts a form to the studio signOutHref, with a tooltip and no API call (TS-399, TS-434)', async () => {
    const { calls } = mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    renderApp(<Settings />, { language: 'es' });
    await screen.findByText('Ana · ana@tenant.test');
    const link = screen.getByTestId('sign-out');
    expect(link).toHaveAttribute('type', 'submit');
    const form = screen.getByTestId('sign-out-form');
    expect(form).toHaveAttribute('method', 'post');
    expect(form).toHaveAttribute('action', HOST.signOutHref);
    expect(link).toHaveTextContent('Cerrar sesión');
    act(() => link.focus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/sesión del estudio/i);
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(0);
  });

  it('a failed /me (not 401, not disabled) shows the account error', async () => {
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json({ error: 'unknown' }, 500) }]);
    renderApp(<Settings />);
    // The unmocked time-zone route fails too (spec 068); the account alert is the first one.
    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent(/your account could not be loaded/i);
  });
});

// spec 057 US5: voice mode is a device preference, offered only where the browser can speak.
describe('Settings — voice mode', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    window.localStorage.clear();
  });

  it('lets the person turn on reading new replies aloud and remembers it', async () => {
    Object.defineProperty(window, 'speechSynthesis', { value: { speak() {}, cancel() {}, pause() {}, resume() {}, getVoices: () => [] }, configurable: true });
    mockFetch([]);
    renderApp(
      <SpeechProvider language="en">
        <Settings />
      </SpeechProvider>,
    );
    const toggle = screen.getByRole('switch', { name: 'Read new replies aloud' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(JSON.parse(window.localStorage.getItem('doctiling-chat:prefs') ?? '{}').voiceReplies).toBe(true);
  });

  it('says so, with no switch, when the browser cannot read aloud', () => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    mockFetch([]);
    renderApp(<Settings />);
    expect(screen.getByText('This browser cannot read aloud.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  // Owner 2026-12-06: phones went back to English. The installed app is scoped to its install locale and an iPhone app
  // keeps its own cookies, so a link to the other locale left the app and the choice was lost on reopen.
  it('the chosen language holds in place: no navigation, the studio cookie remembers it, and the next start reads it', async () => {
    document.cookie = 'NEXT_LOCALE=en; path=/';
    window.history.replaceState(null, '', '/es/chat/settings');
    mockFetch([{ match: on('GET', '/api/chat/me'), respond: () => json(me) }]);
    const view = renderChatApp();
    // The stored choice wins over the URL's locale.
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('language-es'));
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/es/chat/settings');
    expect(document.cookie).toMatch(/NEXT_LOCALE=es/);
    view.unmount();
    window.history.replaceState(null, '', '/en/chat/settings');
    renderChatApp({ basePath: '/en/chat', locale: 'en' });
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
  });

  // Owner report 2026-12-06: the installed phone app came up in English while the person had chosen Spanish elsewhere
  // (that app keeps its own cookies). The account's choice wins, and a change is stored on the account.
  it('[TS-483] the account language wins over this device, and a change is saved to the account', async () => {
    document.cookie = 'NEXT_LOCALE=en; path=/';
    window.history.replaceState(null, '', '/en/chat/settings');
    const { calls } = mockFetch([
      { match: on('GET', '/api/chat/me'), respond: () => json({ ...me, locale: 'es' }) },
      { match: on('PUT', '/api/chat/me/locale'), respond: () => json({ locale: 'en' }) },
    ]);
    renderChatApp({ basePath: '/en/chat', locale: 'en' });
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(document.cookie).toMatch(/NEXT_LOCALE=es/);
    fireEvent.click(screen.getByTestId('language-en'));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/api/chat/me/locale') && c.init.method === 'PUT')).toBe(true));
    const put = calls.find((c) => c.url.endsWith('/api/chat/me/locale'))!;
    expect(JSON.parse(String(put.init.body))).toEqual({ locale: 'en' });
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
  });

  it('a choice made here wins over a late answer from the account (review 2026-12-06)', async () => {
    window.localStorage.clear();
    document.cookie = 'NEXT_LOCALE=es; path=/';
    window.history.replaceState(null, '', '/es/chat/settings');
    let answer: (v: Response) => void = () => {};
    const late = new Promise<Response>((r) => (answer = r));
    mockFetch([
      { match: on('GET', '/api/chat/me'), respond: () => late },
      { match: on('PUT', '/api/chat/me/locale'), respond: () => json({ locale: 'en' }) },
    ]);
    renderChatApp();
    fireEvent.click(await screen.findByTestId('language-en'));
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    await act(async () => answer(json({ ...me, locale: 'es' })));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(document.cookie).toMatch(/NEXT_LOCALE=en/);
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
  });

  it('offline, the choice stays on the device and is stored on the next start (review 2026-12-06)', async () => {
    window.localStorage.clear();
    document.cookie = 'NEXT_LOCALE=es; path=/';
    window.history.replaceState(null, '', '/es/chat/settings');
    let online = false;
    const { calls } = mockFetch([
      { match: on('GET', '/api/chat/me'), respond: () => json({ ...me, locale: 'es' }) },
      { match: on('PUT', '/api/chat/me/locale'), respond: () => (online ? json({ locale: 'en' }) : json({ error: 'network' }, 503)) },
    ]);
    const view = renderChatApp();
    fireEvent.click(await screen.findByTestId('language-en'));
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/me/locale'))).toHaveLength(1));
    expect(JSON.parse(window.localStorage.getItem('doctiling-chat:prefs') ?? '{}').pendingLocale).toBe('en');
    view.unmount();
    online = true;
    renderChatApp();
    // The account still says es, but the pending choice wins and is sent again.
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/me/locale'))).toHaveLength(2));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem('doctiling-chat:prefs') ?? '{}').pendingLocale).toBeUndefined());
    document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
  });
});
