import { useEffect, useRef } from 'react';
import { pageAddress } from './pageUrl';

// Screens and popups are React state, not routes, so the phone's back gesture
// would leave the app. Each open layer adds a history entry numbered by its
// depth; back pops entries and closes every layer above the one landed on.
type Layer = { i: number; close: () => void; escape: () => boolean; page?: string };
const layers: Layer[] = [];
const top = () => layers[layers.length - 1]?.i ?? 0;
const current = (): number => history.state?.backLayer ?? 0;

// A layer closed by the app leaves its entry behind; step back past it.
// Runs after React's effects, so a layer opened in the same render reuses the entry instead.
// Once per step: history.go() lands later, so a second call before then (two layers closing at once)
// would step back twice as far, out of the app.
let stepping = false;
const dropStale = () => {
  const extra = current() - top();
  if (extra <= 0 || stepping) return;
  stepping = true;
  history.go(-extra);
};

// Puts the page on show in the address (/#settings), on its own entry. A popup has no address: it keeps its page's.
// Not while stepping back past stale entries: onPop does it on landing.
const showPage = () => {
  if (current() !== top()) return;
  const page = layers.map((l) => l.page).filter(Boolean).pop();
  const hash = page ? `#${pageAddress(page)}` : '';
  if (location.hash === hash) return;
  try {
    history.replaceState(history.state, '', hash || location.pathname + location.search);
  } catch {
    // Safari refuses after 100 changes in a few seconds, such as an arrow key held down on the Catechism page.
  }
};

let listening = false;
const onPop = () => {
  stepping = false;
  const landed = current();
  while (layers.length && top() > landed) layers.pop()!.close();
  dropStale(); // landed on an entry left by a closed layer
  showPage();
};
// On a computer, Escape is the back gesture, except while typing in a box.
const onKey = (e: KeyboardEvent) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !layers.length || !layers[layers.length - 1].escape()) return;
  if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable=true]')) return;
  e.preventDefault();
  history.back();
};

/**
 * While `open`, the phone's back gesture (or Escape) calls `close` instead of leaving the page.
 * `escape` false leaves Escape alone while this is the top layer.
 * `page` is the layer's address, after the # (lib/pageUrl.ts); a popup has none.
 */
export function useBackLayer(open: boolean, close: () => void, escape = true, page?: string) {
  const closeNow = useRef(close);
  closeNow.current = close;
  const escapeNow = useRef(escape);
  escapeNow.current = escape;
  const mine = useRef<Layer | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!listening) {
      addEventListener('popstate', onPop);
      addEventListener('keydown', onKey);
      listening = true;
    }
    const layer: Layer = { i: top() + 1, close: () => closeNow.current(), escape: () => escapeNow.current };
    stepping = false; // a new entry: the next stale one gets its own step
    if (current() >= layer.i) history.replaceState({ backLayer: layer.i }, '');
    else history.pushState({ backLayer: layer.i }, '');
    layers.push(layer);
    mine.current = layer;
    return () => {
      mine.current = null;
      const at = layers.indexOf(layer);
      if (at === -1) return; // already closed by back
      layers.splice(at, 1);
      queueMicrotask(dropStale);
    };
  }, [open]);

  useEffect(() => {
    if (!mine.current) return;
    mine.current.page = page;
    showPage();
  }, [open, page]);
}
