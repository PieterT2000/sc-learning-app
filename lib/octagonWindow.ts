/**
 * The Larger Catechism's window: an octagon with its two divisions as layers (design/larger-window/layouts.html, B).
 * From the middle out:
 *   the centre            clear glass, then a coin once every question has a medal
 *   Division 1's petals   its nine categories
 *   Division 1's panes    Q1–90
 *   Division 2's petals   its five categories
 *   Division 2's panes    Q91–196
 * Each ring of panes starts at the middle of the top side and runs clockwise. Each petal spans exactly its own questions.
 *
 * Distances are from the centre to the middle of a side, where the window's outer edge is 1. The glass is drawn in
 * lib/windowGlass.ts from these same numbers; the tap targets are the paths here.
 */
import { questionSets, type QuestionSet } from './questionSets';

/** The edges of each layer. The gaps between layers are broad lead. */
export const OCT = {
  centre: 0.2,
  /** Division 1: petals, then panes. */
  petals1: [0.2, 0.442],
  panes1: [0.465, 0.599],
  /** Division 2: petals, then panes. */
  petals2: [0.622, 0.785],
  panes2: [0.808, 0.948],
} as const;

/**
 * Panes on the top and bottom sides, and on each of the other six. The top side needs an even number, so that
 * the first pane can start in the middle of it.
 */
export const SIDES = { ring1: [12, 11], ring2: [14, 13] } as const;
export const panesIn = ([top, other]: readonly [number, number]) => 2 * top + 6 * other;

const TAN = Math.tan(Math.PI / 8);

/** The point `f` panes round a ring, at distance `r`. */
function at(sides: readonly [number, number], f: number, r: number): [number, number] {
  const [top, other] = sides;
  // Counted from the left end of the top side, so each side starts at a whole number of panes.
  let left = (f + top / 2) % panesIn(sides), k = 0;
  const count = () => (k % 4 ? other : top);
  while (left >= count()) left -= count(), k++;
  const along = ((left / count()) * 2 - 1) * r * TAN, a = (k * Math.PI) / 4;
  return [r * Math.sin(a) + along * Math.cos(a), r * Math.cos(a) - along * Math.sin(a)];
}

/** The outline of the ring between distances r0 and r1, from pane f0 to pane f1, in a -100..100 box with y down. */
function path(sides: readonly [number, number], [r0, r1]: readonly [number, number], f0: number, f1: number) {
  // Every whole number of panes is a point, which takes in every corner.
  const fs = Array.from({ length: f1 - f0 + 1 }, (_, i) => f0 + i);
  const p = (f: number, r: number) => at(sides, f, r).map((v, i) => (v * (i ? -100 : 100)).toFixed(2)).join(' ');
  const outer = fs.map((f) => p(f, r1));
  // The centre has no inner edge: going in to the middle and back would draw a line across it.
  const inner = r0 ? fs.reverse().map((f) => p(f, r0)) : [];
  return `M${[...outer, ...inner].join('L')}Z`;
}

export interface OctagonPath {
  d: string;
  /** A pane's question. */
  q?: number;
  /** A petal's category, or the whole catechism for the centre. */
  set?: QuestionSet;
}

/** Every piece's outline, for tapping, picking and the outline round what is picked. */
export function octagonPaths(): OctagonPath[] {
  const sets = questionSets(), out: OctagonPath[] = [];
  const [d1, d2] = sets.filter((s) => s.level === 1);
  for (const [d, sides, petals, panes] of [
    [d1, SIDES.ring1, OCT.petals1, OCT.panes1],
    [d2, SIDES.ring2, OCT.petals2, OCT.panes2],
  ] as const) {
    for (const c of sets.filter((s) => s.level === 2 && s.from >= d.from && s.to <= d.to))
      out.push({ set: c, d: path(sides, petals, c.from - d.from, c.to - d.from + 1) });
    for (let q = d.from; q <= d.to; q++) out.push({ q, d: path(sides, panes, q - d.from, q - d.from + 1) });
  }
  out.push({ set: sets[0], d: path(SIDES.ring1, [0, OCT.centre], 0, panesIn(SIDES.ring1)) });
  return out;
}
