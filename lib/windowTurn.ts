/**
 * Going through the wall between Home (outside the cathedral) and the window's page (inside),
 * design/window/spin-wall.html. Only the things on the screen turn, never the background:
 * each line turns away on its own, top first, about an upright line with its right side
 * swinging forward, and the window turns with them. The screen changes while everything is
 * edge-on, then the other side's lines turn in the same way and the window, still turning,
 * glides to its new place. The inside wall fades in (or out) across the turn.
 */

import { setPan } from './windowGlass';

/** How far the view through the glass slides during the turn, in window radii; negative slides the other way. */
export const PAN = { distance: 0.95 };

/** Slides the view through the glass along with `a`: from `from` to `to` times PAN.distance. */
function panWith(a: Animation, from: number, to: number) {
  const step = () => {
    const p = a.effect?.getComputedTiming().progress;
    if (p == null) return setPan(to * PAN.distance);
    setPan((from + (to - from) * p) * PAN.distance);
    if (a.playState === 'running') requestAnimationFrame(step);
  };
  step();
}

export const TURN_MS = 700;

// The turn starts the moment the window is tapped, at twice its steady speed, and slows to that speed
// by the time everything is edge-on; the second half keeps that steady speed. Each line takes most of a
// half, so it turns at nearly the window's pace.
const LINE_MS = TURN_MS * 0.4; // each line's own turn
const SPREAD_MS = TURN_MS * 0.1; // the lines start spread across this much of each half
const WALL_FROM = 0.23; // the inside wall starts to change at this share of the turn
const WALL_FOR = 0.7; // and takes this share of it
// The first half takes 2/3 as long as the second. Its curve starts at twice the steady speed and ends on it.
const AWAY = 2 / 3;
const SLOWING = 'cubic-bezier(.333,.444,.667,.778)';
const turned = (deg: number) => `perspective(900px) rotateY(${deg}deg)`;

/**
 * The first half: `lines` turn away one after another and the window turns edge-on.
 * `way` is 1 going inside and -1 coming back out, so coming back turns the other way.
 * Resolves with the animations, held at their end until the caller cancels them.
 */
export function turnAway(lines: Element[], win: Element, way: 1 | -1): Promise<Animation[]> {
  const gap = (SPREAD_MS * AWAY) / Math.max(1, lines.length - 1);
  const away = { duration: LINE_MS * AWAY, easing: SLOWING, fill: 'forwards' as const };
  const made = [
    ...lines.map((el, i) => el.animate([{ transform: turned(0) }, { transform: turned(90 * way) }], { ...away, delay: i * gap })),
    win.animate([{ transform: turned(0) }, { transform: turned(90 * way) }], { duration: (TURN_MS / 2) * AWAY, easing: SLOWING, fill: 'forwards' }),
  ];
  panWith(made[made.length - 1], 0, -way);
  return Promise.all(made.map((a) => a.finished)).then(() => made);
}

/** The second half: the window turns in as it glides from `from` to where it now is, and `lines` turn in one after another. */
export function turnIn(lines: Element[], win: Element, from: DOMRect, way: 1 | -1) {
  const to = win.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const glide = win.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}) ${turned(-90 * way)}` },
      { transform: `translate(0px, 0px) scale(1) ${turned(0)}` },
    ],
    { duration: TURN_MS / 2 }
  );
  panWith(glide, way, 0);
  const gap = SPREAD_MS / Math.max(1, lines.length - 1);
  lines.forEach((el, i) =>
    el.animate([{ transform: turned(-90 * way) }, { transform: turned(0) }], {
      duration: LINE_MS,
      delay: i * gap,
      fill: 'backwards',
    })
  );
}

/** The inside wall's fade across the whole turn, started as the turn starts. */
export function fadeWall(wall: Element, inside: boolean) {
  const [a, b] = inside ? [0, 1] : [1, 0];
  wall.animate(
    [
      { opacity: a, offset: 0 },
      { opacity: a, offset: WALL_FROM },
      { opacity: b, offset: WALL_FROM + WALL_FOR },
      { opacity: b, offset: 1 },
    ],
    { duration: (TURN_MS / 2) * (1 + AWAY) }
  );
}
