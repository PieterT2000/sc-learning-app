import { useEffect, useRef } from 'react';

// Screens and popups are React state, not URLs, so the phone's back gesture
// would leave the app. Each open layer adds a history entry numbered by its
// depth; back pops entries and closes every layer above the one landed on.
const layers: { i: number; close: () => void }[] = [];
const top = () => layers[layers.length - 1]?.i ?? 0;
const current = (): number => history.state?.backLayer ?? 0;

// A layer closed by the app leaves its entry behind; step back past it.
// Runs after React's effects, so a layer opened in the same render reuses the entry instead.
const dropStale = () => {
  const extra = current() - top();
  if (extra > 0) history.go(-extra);
};

let listening = false;
const onPop = () => {
  const landed = current();
  while (layers.length && top() > landed) layers.pop()!.close();
  dropStale(); // landed on an entry left by a closed layer
};

/** While `open`, the phone's back gesture calls `close` instead of leaving the page. */
export function useBackLayer(open: boolean, close: () => void) {
  const closeNow = useRef(close);
  closeNow.current = close;

  useEffect(() => {
    if (!open) return;
    if (!listening) {
      addEventListener('popstate', onPop);
      listening = true;
    }
    const layer = { i: top() + 1, close: () => closeNow.current() };
    if (current() >= layer.i) history.replaceState({ backLayer: layer.i }, '');
    else history.pushState({ backLayer: layer.i }, '');
    layers.push(layer);
    return () => {
      const at = layers.indexOf(layer);
      if (at === -1) return; // already closed by back
      layers.splice(at, 1);
      queueMicrotask(dropStale);
    };
  }, [open]);
}
