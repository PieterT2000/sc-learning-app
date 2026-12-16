import { primeVoices } from './tts';

/**
 * A Start button (Home's Jump in, the Start that rises on the window's page,
 * Categories and the Catechism page) folds into a dot while everything else on
 * the screen sinks away. The session then carries the dot on into its loader
 * ring (components/HandsFreeMode.tsx).
 *
 * Call it from the tap: it unlocks audio for iOS there, as the session itself
 * only starts after the animation. Resolves with where the dot ended up, or
 * with nothing under reduced motion (the session then opens without its
 * animation). Resolves with null on a second tap while the first is running.
 */
export function startFromButton(btn: HTMLElement): Promise<DOMRect | undefined | null> {
  if (btn.dataset.starting) return Promise.resolve(null);
  btn.dataset.starting = '1';
  primeVoices();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(undefined);

  const r = btn.getBoundingClientRect();
  const side = (r.width - r.height) / 2;
  const round = `round ${r.height / 2}px`;
  const ease = 'cubic-bezier(.45,0,.2,1)';
  const opts = (duration: number, delay = 0): KeyframeAnimationOptions => ({ duration, delay, easing: ease, fill: 'both' });

  // Everything else sinks: the button's siblings, then its parent's, and so on up to <main>.
  const sink: Element[] = [];
  for (let el: Element = btn; el.parentElement && el.tagName !== 'MAIN'; el = el.parentElement) {
    sink.push(...[...el.parentElement.children].filter((sib) => sib !== el));
  }

  btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }], opts(140));
  // The label: its own colour, and any child with a colour of its own.
  btn.animate([{}, { color: 'rgba(255,255,255,0)' }], opts(150, 120));
  [...btn.children].forEach((el) => el.animate([{}, { opacity: 0 }], opts(150, 120)));
  // All gone by 440ms, when the session takes over.
  sink.forEach((el, i) =>
    el.animate([{}, { opacity: 0, transform: 'translateY(18px)' }], opts(300, 100 + Math.min(i, 3) * 13))
  );
  return btn
    .animate([{ clipPath: `inset(0 0 ${round})` }, { clipPath: `inset(0 ${side}px ${round})` }], opts(300, 140))
    .finished.then(() => new DOMRect(r.left + side, r.top, r.height, r.height));
}
