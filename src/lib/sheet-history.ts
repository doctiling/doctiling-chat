// Android's back key inside the mobile app walks the page's history (doctiling-mobile, studio-view). An open sheet
// takes one entry of it, at the same address, so that back closes the sheet and not the screen under it. However many
// sheets are open or follow one another there is a single entry.
import * as React from 'react';
import { useNativeLook } from './install';

type Closer = { close: () => void };

const open: Closer[] = [];
// Our own history.back() is on its way: its popstate is not the person's.
let leaving = false;
let afterLeaving: (() => void) | null = null;
let timer: number | undefined;
let listening = false;

const onEntry = () => (window.history.state as { sheet?: boolean } | null)?.sheet === true;

function settle() {
  timer = undefined;
  if (leaving) return;
  if (open.length > 0 && !onEntry()) window.history.pushState({ sheet: true }, '');
  else if (open.length === 0 && onEntry()) {
    leaving = true;
    window.history.back();
  }
}

// Later, so one sheet that closes while the next opens is no change at all.
function schedule() {
  if (timer === undefined) timer = window.setTimeout(settle, 0);
}

function onPop() {
  if (leaving) {
    leaving = false;
    const next = afterLeaving;
    afterLeaving = null;
    next?.();
  } else if (!onEntry()) open[open.length - 1]?.close();
  // A sheet that stays (it is saving, or another was under it) takes its entry again.
  schedule();
}

/** For the router: runs `go` now, telling it whether it stands on a sheet's entry and should take its place. */
export function leaveSheetEntry(go: (replace: boolean) => void) {
  if (leaving) afterLeaving = () => go(false);
  else go(onEntry());
}

export function useBackCloses(isOpen: boolean, close: () => void) {
  const active = useNativeLook() && isOpen;
  const latest = React.useRef(close);
  React.useEffect(() => {
    latest.current = close;
  });
  React.useEffect(() => {
    if (!active) return;
    if (!listening) {
      listening = true;
      window.addEventListener('popstate', onPop);
    }
    const closer: Closer = { close: () => latest.current() };
    open.push(closer);
    schedule();
    return () => {
      open.splice(open.indexOf(closer), 1);
      schedule();
    };
  }, [active]);
}
