// @ts-expect-error -- the project has no @types/react-dom; flushSync is React 18's own export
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
 * Not for the session's opening, the review page or Home's window page, which
 * have animations of their own.
 */
export function goTo(change: () => void, direction: 'forward' | 'back') {
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  document.documentElement.dataset.nav = direction;
  doc.startViewTransition(() => flushSync(change));
}
