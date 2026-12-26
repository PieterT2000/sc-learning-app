/**
 * The Larger Catechism's window, a stand-in until the window has its own design session: an oval with
 * two round windows stacked inside it, touching at the middle, a bar of lead across the middle, and the
 * space between the circles and the oval filled with panes that fan out from each circle's centre.
 *
 * Every pane is a question, 196 in all:
 *   top circle's ring        Q1–48     (48)   clockwise from its top
 *   top fan                  Q49–90    (42)   right side top to middle, then left side middle to top
 *   bottom fan               Q91–132   (42)   right side middle to bottom, then left side bottom to middle
 *   bottom circle's ring     Q133–196  (64)   clockwise from its top
 * So Division 1 (Q1–90) is the top half and Division 2 (Q91–196) the bottom half. Inside each circle the
 * petals are that division's categories, sized by how many questions each has, and the centre is the division.
 *
 * Units are the window's: the square it is drawn in runs from -1 to 1, y up. `pieceAt` is the one
 * definition of what is where; the glass (lib/windowGlass.ts) draws from a map made by it, and
 * the tap targets (`ovalPaths`) trace the same shapes.
 */
import { questionSets, type QuestionSet } from './questionSets';

/** The oval's half-width (its half-height is 1), and where its frame starts, as a share of its size. */
export const RX = 0.66;
export const FRAME = 0.94;
/** Half the thickness of the bar of lead across the middle. */
export const BAR = 0.014;
/** Each circle: centre height, outer edge, its broad lead, the ring of panes, the inner lead, the petals and the centre. */
export const C = 0.4;
export const CIRCLE = { out: 0.4, band: 0.375, ringIn: 0.29, innerBand: 0.275, centre: 0.175 };

export const RING = { top: 48, bottom: 64 };
/** Panes in each quarter of the fan (top right, top left, bottom right, bottom left). */
export const FAN = 21;
export const PANES = RING.top + RING.bottom + 4 * FAN;

const TAU = 2 * Math.PI;

const divisions = () => questionSets().filter((s) => s.level === 1);
const categoriesIn = (d: QuestionSet) => questionSets().filter((s) => s.level === 2 && s.from >= d.from && s.to <= d.to);

/** Where each petal starts and ends, as an angle clockwise from the circle's top: a share of the circle as large as its share of the division. */
function petals(d: QuestionSet) {
  const n = d.to - d.from + 1;
  return categoriesIn(d).map((c) => ({ set: c, a0: ((c.from - d.from) / n) * TAU, a1: ((c.to - d.from + 1) / n) * TAU }));
}

/**
 * How far the fan reaches from the top circle's centre at angle a (clockwise from straight up): to the
 * inner edge of the oval's frame, or to the bar across the middle, whichever comes first.
 */
function fanR(a: number) {
  const [s, c] = [Math.sin(a), Math.cos(a)];
  // (r·s / (RX·FRAME))² + ((C + r·c) / FRAME)² = 1
  const qa = (s / (RX * FRAME)) ** 2 + (c / FRAME) ** 2, qb = (2 * C * c) / FRAME ** 2, qc = (C / FRAME) ** 2 - 1;
  const toOval = (-qb + Math.sqrt(qb * qb - 4 * qa * qc)) / (2 * qa);
  return c < 0 ? Math.min(toOval, -C / c) : toOval;
}

/**
 * The fan's dividing lines, as angles round the circle's centre from straight up (0) to straight down (π),
 * where the circles touch. Spaced so the panes are the same width along their outer edge: the frame,
 * then the bar across the middle.
 */
const FAN_ANGLES: number[] = (() => {
  // The spacing stops short of where the circles touch, so the last pane takes in that corner instead of
  // being squeezed to nothing under the bar.
  const end = Math.atan2(0.2, -C);
  const steps = 4000;
  const pts = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * end, r = fanR(a);
    return [r * Math.sin(a), C + r * Math.cos(a)];
  });
  const len = [0];
  for (let i = 1; i <= steps; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const out = [0];
  for (let k = 1; k < FAN; k++) {
    const i = len.findIndex((l) => l >= (len[steps] * k) / FAN);
    out.push(Math.atan2(pts[i][0], pts[i][1] - C));
  }
  out.push(Math.PI);
  return out;
})();

/** Which question a fan pane is: `k` counts from the top (or bottom) of the oval towards the middle. */
function fanQuestion(top: boolean, right: boolean, k: number) {
  if (top) return right ? RING.top + 1 + k : RING.top + 2 * FAN - k;
  const start = RING.top + 2 * FAN;
  return right ? start + FAN - k : start + FAN + 1 + k;
}

export type Piece =
  | { kind: 'pane'; q: number }
  | { kind: 'petal'; set: QuestionSet }
  | { kind: 'centre'; set: QuestionSet }
  | { kind: 'lead' }
  | { kind: 'outside' };

/** What is at this point of the window. */
export function pieceAt(x: number, y: number): Piece {
  if (Math.hypot(x / RX, y) >= FRAME) return { kind: Math.hypot(x / RX, y) < 1 ? 'lead' : 'outside' };
  if (Math.abs(y) < BAR) return { kind: 'lead' };
  const top = y >= 0;
  const cy = top ? C : -C;
  const d = Math.hypot(x, y - cy);
  if (d < CIRCLE.out) {
    if (d >= CIRCLE.band || (d >= CIRCLE.innerBand && d < CIRCLE.ringIn)) return { kind: 'lead' };
    let a = Math.atan2(x, y - cy);
    if (a < 0) a += TAU;
    const division = divisions()[top ? 0 : 1];
    if (d >= CIRCLE.ringIn) {
      const n = top ? RING.top : RING.bottom;
      return { kind: 'pane', q: (top ? 1 : PANES - RING.bottom + 1) + Math.min(n - 1, Math.floor((a / TAU) * n)) };
    }
    if (d >= CIRCLE.centre) return { kind: 'petal', set: petals(division).find((p) => a < p.a1)?.set ?? petals(division).at(-1)!.set };
    return { kind: 'centre', set: division };
  }
  // The fan: the angle round the circle's centre, from straight up (or, below, straight down).
  const phi = Math.atan2(Math.abs(x), Math.abs(y) - C);
  let k = FAN_ANGLES.findIndex((f) => f > phi) - 1;
  if (k < 0) k = FAN - 1;
  return { kind: 'pane', q: fanQuestion(top, x >= 0, Math.min(k, FAN - 1)) };
}

/* ---------------- the tap targets, as SVG paths in a -100..100 box, y down ---------------- */

const P = (x: number, y: number) => `${(x * 100).toFixed(2)} ${(-y * 100).toFixed(2)}`;

function arcPath(cy: number, r0: number, r1: number, a0: number, a1: number) {
  const at = (r: number, a: number) => P(r * Math.sin(a), cy + r * Math.cos(a));
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${at(r1, a0)}A${r1 * 100} ${r1 * 100} 0 ${large} 1 ${at(r1, a1)}L${at(r0, a1)}A${r0 * 100} ${r0 * 100} 0 ${large} 0 ${at(r0, a0)}Z`;
}

/** A fan pane: out from the circle along one line, round its outer edge, and back in along the next line. */
function fanPath(top: boolean, right: boolean, k: number) {
  const sx = right ? 1 : -1, sy = top ? 1 : -1;
  const at = (r: number, a: number) => P(sx * r * Math.sin(a), sy * (C + r * Math.cos(a)));
  const [f0, f1] = [FAN_ANGLES[k], FAN_ANGLES[k + 1]];
  const steps = 10;
  const outer = Array.from({ length: steps + 1 }, (_, i) => f0 + ((f1 - f0) * i) / steps).map((a) => at(fanR(a), a));
  const inner = Array.from({ length: steps + 1 }, (_, i) => f1 - ((f1 - f0) * i) / steps).map((a) => at(CIRCLE.out, a));
  return `M${[...outer, ...inner].join('L')}Z`;
}

export interface OvalPath {
  d: string;
  q?: number;
  set?: QuestionSet;
  kind: 'pane' | 'petal' | 'centre';
}

/** Every piece's outline, for tapping, picking and the outline round what is picked. */
export function ovalPaths(): OvalPath[] {
  const [d1, d2] = divisions();
  const out: OvalPath[] = [];
  for (const [top, d] of [[true, d1], [false, d2]] as const) {
    const cy = top ? C : -C;
    for (const p of petals(d)) out.push({ kind: 'petal', set: p.set, d: arcPath(cy, CIRCLE.centre, CIRCLE.innerBand, p.a0, p.a1) });
    const n = top ? RING.top : RING.bottom;
    const first = top ? 1 : PANES - RING.bottom + 1;
    for (let i = 0; i < n; i++) out.push({ kind: 'pane', q: first + i, d: arcPath(cy, CIRCLE.ringIn, CIRCLE.band, (i / n) * TAU, ((i + 1) / n) * TAU) });
    for (const right of [true, false]) for (let k = 0; k < FAN; k++) out.push({ kind: 'pane', q: fanQuestion(top, right, k), d: fanPath(top, right, k) });
    out.push({ kind: 'centre', set: d, d: `M${P(-CIRCLE.centre, cy)}a${CIRCLE.centre * 100} ${CIRCLE.centre * 100} 0 1 0 ${CIRCLE.centre * 200} 0a${CIRCLE.centre * 100} ${CIRCLE.centre * 100} 0 1 0 ${-CIRCLE.centre * 200} 0Z` });
  }
  return out;
}

/* ---------------- the map the glass is drawn from ---------------- */

/** Where each petal and centre keeps its progress, after the panes (see `slots` in lib/windowGlass.ts). */
export interface OvalSlots {
  cat0: number;
  div0: number;
}

/**
 * The window as two textures `size` pixels square: which piece each pixel is (red: its progress slot,
 * 255 for lead; green: 255 in a centre), and how far each pixel is from the lead round its piece
 * (red) and from the nearest joint, where three pieces meet (green), in thousandths of the window's width.
 */
export function ovalMaps(size: number, slots: OvalSlots): { pieces: Uint8Array; distance: Uint8Array } {
  const cats = questionSets().filter((s) => s.level === 2);
  const divs = divisions();
  const id = new Int16Array(size * size);
  const pieces = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      // Row 0 is the bottom of the window, as WebGL reads a texture.
      const x = ((i + 0.5) / size) * 2 - 1, y = ((j + 0.5) / size) * 2 - 1;
      const p = pieceAt(x, y);
      const slot =
        p.kind === 'pane' ? p.q - 1
        : p.kind === 'petal' ? slots.cat0 + cats.indexOf(p.set)
        : p.kind === 'centre' ? slots.div0 + divs.indexOf(p.set)
        : 255;
      const n = j * size + i;
      id[n] = slot;
      pieces[n * 4] = slot;
      pieces[n * 4 + 1] = p.kind === 'centre' ? 255 : 0;
      pieces[n * 4 + 3] = 255;
    }
  // Seeds for the two distances: pixels next to another piece, and pixels where three or more pieces meet.
  const INF = 1e9;
  const edge = new Float32Array(size * size).fill(INF);
  const joint = new Float32Array(size * size).fill(INF);
  for (let j = 1; j < size - 1; j++)
    for (let i = 1; i < size - 1; i++) {
      const n = j * size + i;
      const near = new Set([id[n], id[n - 1], id[n + 1], id[n - size], id[n + size], id[n - size - 1], id[n - size + 1], id[n + size - 1], id[n + size + 1]]);
      if (near.size > 1) edge[n] = 0.5;
      if (near.size > 2) joint[n] = 0.5;
    }
  chamfer(edge, size);
  chamfer(joint, size);
  const distance = new Uint8Array(size * size * 4);
  const scale = (2 / size) * 1000; // pixels to thousandths of the window's width
  for (let n = 0; n < size * size; n++) {
    distance[n * 4] = Math.min(255, edge[n] * scale);
    distance[n * 4 + 1] = Math.min(255, joint[n] * scale);
    distance[n * 4 + 3] = 255;
  }
  return { pieces, distance };
}

/** Distance in pixels from the nearest seed (0.5), by two passes over the grid; close to true distance. */
function chamfer(d: Float32Array, size: number) {
  const a = 1, b = Math.SQRT2;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const n = j * size + i;
      let v = d[n];
      if (i > 0) v = Math.min(v, d[n - 1] + a);
      if (j > 0) {
        v = Math.min(v, d[n - size] + a);
        if (i > 0) v = Math.min(v, d[n - size - 1] + b);
        if (i < size - 1) v = Math.min(v, d[n - size + 1] + b);
      }
      d[n] = v;
    }
  for (let j = size - 1; j >= 0; j--)
    for (let i = size - 1; i >= 0; i--) {
      const n = j * size + i;
      let v = d[n];
      if (i < size - 1) v = Math.min(v, d[n + 1] + a);
      if (j < size - 1) {
        v = Math.min(v, d[n + size] + a);
        if (i < size - 1) v = Math.min(v, d[n + size + 1] + b);
        if (i > 0) v = Math.min(v, d[n + size - 1] + b);
      }
      d[n] = v;
    }
}
