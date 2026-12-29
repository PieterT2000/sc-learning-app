import { flushSync } from 'react-dom';

/**
 * Moving between screens: Home to and from Catechism Reference, Categories and
 * Settings, and any page opened from another (a deeper page goes 'forward',
 * returning goes 'back'). Wrap the state change that swaps the screen:
 *
 *   goTo(() => setView('settings'), 'forward');
 *
 * The browser's view transitions take a picture of the screen before and after
 * the change and animate between them (app/globals.css): going forward, the old
 * screen slides a little to the left and fades as the new one comes in from the
 * right; going back is the reverse. Where view transitions aren't supported, or
 * with reduced motion, the change just happens.
 *
 * Home to the other catechism's Home is 'to-larger' or 'to-shorter': one window rolls off the side as the other
 * rolls in, and what both pages share (the title, the buttons) stays where it is and takes the new colour.
 *
 * Not for the session's opening, the review page or Home's window page, which
 * have animations of their own.
 */
export function goTo(change: () => void, direction: 'forward' | 'back' | 'to-larger' | 'to-shorter') {
  const doc = document as Document & { startViewTransition?: (update: () => void | Promise<void>) => unknown };
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  document.documentElement.dataset.nav = direction;
  doc.startViewTransition(() => {
    flushSync(change);
    if (direction === 'to-larger' || direction === 'to-shorter') return windowDrawn();
  });
}

/** Home reads its progress just after it first appears, and only then has a window to take a picture of. Gives up after half a second. */
async function windowDrawn() {
  for (let i = 0; i < 50 && !document.querySelector('[data-home="window"] canvas'); i++) await new Promise((r) => setTimeout(r, 10));
}
