import * as React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@doctiling/ui/atoms/button';
import { useLanguage } from '../i18n/use-language';
import { getPrefs, setPrefs } from '../lib/storage';

/** The chat's tours: the home (base list) and a conversation. */
export type TourId = 'home' | 'conversation';

/** A step points at an element marked `data-tour="<target>"`; steps whose element is not on screen are skipped. */
export const TOURS: Record<TourId, readonly string[]> = {
  home: ['kb-list', 'home-composer', 'new-kb', 'inbox', 'settings', 'go-to-studio'],
  conversation: ['composer', 'documents', 'kb-menu'],
};

const RESTART_EVENT = 'doctiling-chat:tour-restart';
/** Time for the screen to draw its targets before the tour measures them. */
export const TOUR_DELAY_MS = 700;
const PAD = 6;

export function isTourDone(id: TourId): boolean {
  return getPrefs().toursDone?.includes(id) === true;
}

function markDone(id: TourId) {
  const done = new Set(getPrefs().toursDone ?? []);
  done.add(id);
  setPrefs({ toursDone: [...done] });
}

/** Settings: every tour shows again, starting with the one on screen now. */
export function restartTours() {
  setPrefs({ toursDone: [] });
  window.dispatchEvent(new Event(RESTART_EVENT));
}

const visibleTarget = (target: string): HTMLElement | null => {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
};

/**
 * Owner 2026-12-05: a guided tour of the chat, on a phone and on a desktop. Shown once per device and tour
 * (preference), restarted from Settings. A spotlight on each element and a card that explains it.
 */
export function Tour({ id, enabled = true, after }: { id: TourId; enabled?: boolean; /** Waits until this tour is done. */ after?: TourId }) {
  const { t } = useLanguage();
  const [steps, setSteps] = React.useState<string[] | null>(null);
  const [index, setIndex] = React.useState(0);
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);

  const start = React.useCallback(() => {
    const present = TOURS[id].filter((target) => visibleTarget(target));
    if (present.length === 0) return;
    setIndex(0);
    setSteps(present);
  }, [id]);

  React.useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => {
      if (!isTourDone(id) && (!after || isTourDone(after))) start();
    }, TOUR_DELAY_MS);
    const onRestart = () => window.setTimeout(start, TOUR_DELAY_MS);
    window.addEventListener(RESTART_EVENT, onRestart);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(RESTART_EVENT, onRestart);
    };
  }, [id, enabled, after, start]);

  const target = steps?.[index];
  React.useLayoutEffect(() => {
    if (!target) return;
    const measure = () => {
      const el = visibleTarget(target);
      setRect(el ? el.getBoundingClientRect() : null);
    };
    visibleTarget(target)?.scrollIntoView?.({ block: 'nearest' });
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [target]);

  React.useEffect(() => {
    if (target) cardRef.current?.focus();
  }, [target]);

  if (!steps || !target) return null;

  const finish = () => {
    markDone(id);
    setSteps(null);
  };
  const last = index === steps.length - 1;
  const next = () => (last ? finish() : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') finish();
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') back();
    else return;
    e.preventDefault();
  };

  const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
  const vw = typeof window === 'undefined' ? 400 : window.innerWidth;
  const below = !rect || rect.top + rect.height / 2 < vh / 2;
  const cardWidth = Math.min(340, vw - 24);
  const left = rect ? Math.min(Math.max(12, rect.left + rect.width / 2 - cardWidth / 2), vw - cardWidth - 12) : (vw - cardWidth) / 2;
  const cardStyle: React.CSSProperties = rect
    ? below
      ? { top: rect.bottom + PAD + 10, left, width: cardWidth }
      : { bottom: vh - rect.top + PAD + 10, left, width: cardWidth }
    : { top: vh / 3, left, width: cardWidth };

  return createPortal(
    <div className="fixed inset-0 z-[60]" data-testid="tour" data-tour-step={target}>
      {/* Clicks outside the card do nothing: the tour ends with its own buttons or Escape. */}
      <div className="absolute inset-0" aria-hidden="true" />
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-xl ring-2 ring-primary transition-all duration-200"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)',
          }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="absolute rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-xl outline-none"
        style={cardStyle}
      >
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('tour.progress', { step: index + 1, total: steps.length })}</p>
        <h2 id="tour-title" className="mt-1 font-display text-lg font-semibold leading-tight">
          {t(`tour.${id}.${target}.title`)}
        </h2>
        <p id="tour-body" className="mt-1.5 text-sm text-muted-foreground">
          {t(`tour.${id}.${target}.body`)}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={finish} data-testid="tour-skip">
            {t('tour.skip')}
          </Button>
          <span className="flex-1" />
          {index > 0 && (
            <Button variant="outline" size="sm" className="min-h-[44px]" onClick={back}>
              {t('tour.back')}
            </Button>
          )}
          <Button size="sm" className="min-h-[44px]" onClick={next} data-testid="tour-next">
            {last ? t('tour.done') : t('tour.next')}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
