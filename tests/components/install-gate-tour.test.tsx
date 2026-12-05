// Web spec 045 FR-025 amendment 2026-12-05 (install before anything else) and the chat tour (owner 2026-12-05).
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallGate, PROMPT_WAIT_MS } from '../../src/components/InstallGate';
import { Tour, TOUR_DELAY_MS, isTourDone, restartTours } from '../../src/components/Tour';
import { _setDeferredPromptForTests, type BeforeInstallPromptEvent } from '../../src/lib/install';
import { reportApiAnswer, reportNetworkSuccess, useOnline } from '../../src/lib/online';
import { KnowledgeBases } from '../../src/screens/KnowledgeBases';
import { stubEventSource } from '../helpers/event-source';
import { json, mockFetch, on, renderApp, setViewport } from '../helpers/render';

const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const setUa = (ua: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
const setStandalone = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone') && matches, media: q, addEventListener() {}, removeEventListener() {} }));
const app = <p>the chat</p>;

describe('InstallGate', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    setUa(ANDROID_UA);
  });
  afterEach(() => {
    _setDeferredPromptForTests(null);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('on a desktop never blocks, even when the browser could install (owner 2026-12-05)', () => {
    setUa(DESKTOP_UA);
    setStandalone(false);
    _setDeferredPromptForTests({ prompt: vi.fn(), userChoice: Promise.resolve({ outcome: 'dismissed' }) } as unknown as BeforeInstallPromptEvent);
    renderApp(<InstallGate>{app}</InstallGate>);
    expect(screen.getByText('the chat')).toBeInTheDocument();
    expect(screen.queryByTestId('install-gate')).toBeNull();
  });

  it('lets the installed app straight in', () => {
    setStandalone(true);
    renderApp(<InstallGate>{app}</InstallGate>);
    expect(screen.getByText('the chat')).toBeInTheDocument();
  });

  it('on a phone, in the browser, asks to install, with no way around while the browser can install', async () => {
    setStandalone(false);
    const prompt = vi.fn(async () => {});
    _setDeferredPromptForTests({ prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) } as unknown as BeforeInstallPromptEvent);
    renderApp(<InstallGate>{app}</InstallGate>);
    expect(screen.queryByText('the chat')).toBeNull();
    expect(screen.queryByTestId('install-gate-continue')).toBeNull();
    fireEvent.click(screen.getByTestId('install-gate-install'));
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('All set!')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('install-gate-continue'));
    expect(screen.getByText('the chat')).toBeInTheDocument();
  });

  it('on iOS shows the steps and no way around', () => {
    setStandalone(false);
    setUa(IOS_UA);
    renderApp(<InstallGate>{app}</InstallGate>, { language: 'es' });
    expect(screen.getByTestId('install-gate-ios')).toHaveTextContent('Añadir a pantalla de inicio');
    expect(screen.queryByTestId('install-gate-continue')).toBeNull();
  });

  it('a browser that cannot install offers to go on, for this session', () => {
    vi.useFakeTimers();
    setStandalone(false);
    renderApp(<InstallGate>{app}</InstallGate>);
    expect(screen.queryByTestId('install-gate-continue')).toBeNull();
    act(() => vi.advanceTimersByTime(PROMPT_WAIT_MS));
    expect(screen.getByTestId('install-gate-unsupported')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('install-gate-continue'));
    expect(screen.getByText('the chat')).toBeInTheDocument();
    expect(window.sessionStorage.getItem('doctiling-chat:continue-in-browser')).toBe('1');
  });
});

// jsdom lays nothing out: give the tour's targets a size.
function sized(testId: string) {
  return { getBoundingClientRect: () => ({ top: 10, left: 10, bottom: 50, right: 110, width: 100, height: 40, x: 10, y: 10, toJSON() {} }) as DOMRect, testId };
}

describe('Tour', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.useRealTimers());

  function Targets() {
    const ref = (el: HTMLElement | null) => {
      if (el) el.getBoundingClientRect = sized('').getBoundingClientRect;
    };
    return (
      <>
        <div data-tour="kb-list" ref={ref} />
        <div data-tour="settings" ref={ref} />
        <div data-tour="inbox" />
      </>
    );
  }

  it('walks the steps on screen once, skipping those not drawn, and remembers it was done', () => {
    vi.useFakeTimers();
    renderApp(
      <>
        <Targets />
        <Tour id="home" />
      </>,
    );
    act(() => vi.advanceTimersByTime(TOUR_DELAY_MS));
    expect(screen.getByTestId('tour')).toHaveAttribute('data-tour-step', 'kb-list');
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tour-next'));
    expect(screen.getByTestId('tour')).toHaveAttribute('data-tour-step', 'settings');
    fireEvent.click(screen.getByTestId('tour-next'));
    expect(screen.queryByTestId('tour')).toBeNull();
    expect(isTourDone('home')).toBe(true);
  });

  it('does not show again once done, and Settings restarts it', () => {
    vi.useFakeTimers();
    renderApp(
      <>
        <Targets />
        <Tour id="home" />
      </>,
    );
    act(() => vi.advanceTimersByTime(TOUR_DELAY_MS));
    fireEvent.click(screen.getByTestId('tour-skip'));
    expect(screen.queryByTestId('tour')).toBeNull();
    act(() => restartTours());
    act(() => vi.advanceTimersByTime(TOUR_DELAY_MS));
    expect(screen.getByTestId('tour')).toBeInTheDocument();
  });

  it('a tour that waits for another stays quiet until that one is done', () => {
    vi.useFakeTimers();
    renderApp(
      <>
        <div data-tour="composer" ref={(el) => {
            if (el) el.getBoundingClientRect = sized('').getBoundingClientRect;
          }} />
        <Tour id="conversation" after="home" />
      </>,
    );
    act(() => vi.advanceTimersByTime(TOUR_DELAY_MS));
    expect(screen.queryByTestId('tour')).toBeNull();
  });
});

describe('KnowledgeBases — go to the studio', () => {
  beforeEach(() => {
    stubEventSource();
    window.localStorage.setItem('doctiling-chat:prefs', JSON.stringify({ toursDone: ['home'] }));
  });
  it('the desktop sidebar links the studio in the same window; the phone screen does not', async () => {
    mockFetch([{ match: on('GET', '/api/chat/knowledge-bases'), respond: () => json({ items: [] }) }]);
    setViewport('desktop');
    const { unmount } = renderApp(<KnowledgeBases variant="sidebar" />);
    const link = await screen.findByTestId('sidebar-go-to-studio');
    expect(link).toHaveAttribute('href', '/es/kb');
    expect(link).not.toHaveAttribute('target');
    unmount();
    renderApp(<KnowledgeBases />);
    await screen.findByTestId('kb-empty');
    expect(screen.queryByTestId('sidebar-go-to-studio')).toBeNull();
  });
});

describe('offline copy', () => {
  function Probe() {
    return <p>{useOnline() ? 'online' : 'offline'}</p>;
  }
  it('an answer from the offline copy shows offline, and a screen success does not hide it until a real answer', () => {
    renderApp(<Probe />);
    expect(screen.getByText('online')).toBeInTheDocument();
    act(() => reportApiAnswer(true));
    act(() => reportNetworkSuccess());
    expect(screen.getByText('offline')).toBeInTheDocument();
    act(() => {
      reportApiAnswer(false);
      reportNetworkSuccess();
    });
    expect(screen.getByText('online')).toBeInTheDocument();
  });
});

describe('isMobileDevice', () => {
  it('phones and tablets are mobile; a desktop browser is not', async () => {
    const { isMobileDevice } = await import('../../src/lib/install');
    expect(isMobileDevice(ANDROID_UA)).toBe(true);
    expect(isMobileDevice(IOS_UA)).toBe(true);
    expect(isMobileDevice(DESKTOP_UA)).toBe(false);
  });
});
