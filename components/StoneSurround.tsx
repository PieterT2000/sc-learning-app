import { useMemo } from 'react';
import { BUILD_DELAY_MS, BUILD_MS } from './RoseWindow';

/**
 * Outlines of the stone wall round the window, on both sides of the wall: a ring of wedge-shaped stones
 * round the frame, then rows of rough rectangular and lopsided stones that fade out further away. Sized in window radii and drawn round
 * the window it sits in, so it moves and turns with it.
 */

const OUTSIDE = 0.69; // how strong the outlines are on Home
const INSIDE = 0.41; // and on the window's page
const REACH = 1.85; // how far they reach from the window's centre, in window radii
const SIZE = 0.5; // how big the stones are

const RING_IN = 1.01;
// Repeatable "random" numbers, so the wall looks the same each time.
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
type Pt = [number, number];

/** A closed outline through these corners, with the corners slightly rounded, so each stone looks worn. */
function rounded(poly: Pt[], t = 0.18) {
  const lerp = (a: Pt, b: Pt, k: number) => `${(a[0] + (b[0] - a[0]) * k).toFixed(3)} ${(a[1] + (b[1] - a[1]) * k).toFixed(3)}`;
  let d = '';
  poly.forEach((v, i) => {
    const prev = poly[(i + poly.length - 1) % poly.length], next = poly[(i + 1) % poly.length];
    d += `${i ? 'L' : 'M'}${lerp(v, prev, t)}Q${v[0].toFixed(3)} ${v[1].toFixed(3)} ${lerp(v, next, t)}`;
  });
  return d + 'Z';
}

const centre = (poly: Pt[]): Pt => [poly.reduce((a, p) => a + p[0], 0) / poly.length, poly.reduce((a, p) => a + p[1], 0) / poly.length];

/** Shrinks a stone towards its middle, leaving a joint round it. */
function shrink(poly: Pt[], k: number): Pt[] {
  const [cx, cy] = centre(poly);
  return poly.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}

/** A stone that runs into the ring is cut to fit round it: any part inside radius r is pushed out to it. */
function fitRound(poly: Pt[], r: number): Pt[] {
  const fine: Pt[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    for (let k = 0; k < 4; k++) fine.push([a[0] + ((b[0] - a[0]) * k) / 4, a[1] + ((b[1] - a[1]) * k) / 4]);
  });
  const pushed = fine.map(([x, y]): Pt => {
    const h = Math.hypot(x, y);
    return h >= r ? [x, y] : [(x / h) * r, (y / h) * r];
  });
  // keep only the corners: drop points that sit on a straight line between their neighbours
  return pushed.filter((p, i) => {
    const a = pushed[(i + pushed.length - 1) % pushed.length], b = pushed[(i + 1) % pushed.length];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-5;
  });
}

const area = (poly: Pt[]) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export interface Stone {
  d: string;
  /** Distance of its middle from the window's centre, for the order they appear in. */
  r: number;
}

function geometry(reach: number, size: number) {
  // The ring: wedge stones of uneven widths, with uneven outer ends.
  const out = RING_IN + 0.3 * size;
  const widths: number[] = [];
  for (let i = 0; i < 18; i++) widths.push(0.7 + rand(i + 900) * 0.6);
  const total = widths.reduce((a, b) => a + b, 0);
  const stones: Stone[] = [];
  let a = rand(5) * 0.3, outMax = 0;
  widths.forEach((w, i) => {
    const a0 = a, a1 = a + (w / total) * 2 * Math.PI;
    a = a1;
    const r1 = out + (rand(i + 400) - 0.5) * 0.1 * size;
    outMax = Math.max(outMax, r1);
    const at = (r: number, t: number): Pt => [r * Math.sin(t), -r * Math.cos(t)];
    const poly = [0, 1, 2, 3].map((k) => at(RING_IN, a0 + ((a1 - a0) * k) / 3));
    poly.push(...[3, 2, 1, 0].map((k) => at(r1, a0 + ((a1 - a0) * k) / 3)));
    stones.push({ d: rounded(shrink(poly, 0.92), 0.12), r: 0 });
  });
  // Beyond it, rough coursed stone: rows of uneven height. Each row is cut into stones by joints that lean a
  // little, so a stone is a rough rectangle or a lopsided trapezium. Neighbours share their edges, and rows share
  // the slightly wavy lines between them, so no two stones overlap.
  const fit = outMax + 0.05 * size;
  let n = 0;
  const lines: number[] = [-reach - rand(77) * 0.4 * size];
  while (lines[lines.length - 1] < reach + 0.6 * size) lines.push(lines[lines.length - 1] + (0.36 + rand(++n) * 0.22) * size);
  // the line between rows, a little wavy so tops and bottoms aren't level
  const wave = (i: number, x: number) => lines[i] + Math.sin(x * 3.1 + i * 1.7) * 0.03 * size;
  for (let i = 0; i + 1 < lines.length; i++) {
    const joints: number[] = [];
    for (let x = -reach - rand(++n) * 0.6 * size; x < reach + 0.8 * size; x += (0.55 + rand(++n) * 0.5) * size) joints.push(x);
    const lean = joints.map(() => (rand(++n) - 0.5) * 0.24 * size); // < half the narrowest stone, so joints never cross
    for (let k = 0; k + 1 < joints.length; k++) {
      const tl = joints[k] + lean[k], tr = joints[k + 1] + lean[k + 1];
      const bl = joints[k] - lean[k], br = joints[k + 1] - lean[k + 1];
      let poly: Pt[] = [[tl, wave(i, tl)], [tr, wave(i, tr)], [br, wave(i + 1, br)], [bl, wave(i + 1, bl)]];
      if (Math.hypot(...centre(poly)) < fit) continue; // under the ring
      if (poly.some(([px, py]) => Math.hypot(px, py) < fit)) poly = fitRound(poly, fit);
      poly = shrink(poly, 0.9);
      if (area(poly) < 0.04 * size * size) continue;
      stones.push({ d: rounded(poly), r: Math.hypot(...centre(poly)) });
    }
  }
  return stones;
}

export function StoneSurround({ outside, intro = false }: { outside: boolean; intro?: boolean }) {
  const reach = REACH, size = SIZE;
  const all = useMemo(() => geometry(reach, size), [reach, size]);
  // On app open the stones are laid one by one, from the ring outwards, while the window builds itself.
  const order = useMemo(() => all.map((s, i) => [s.r + rand(i + 3000) * 0.3, i]).sort((x, y) => x[0] - y[0]).map(([, i], k) => [i, k]), [all]);
  const delay = new Map(order.map(([i, k]) => [i, BUILD_DELAY_MS + (k / all.length) * BUILD_MS]));
  const fade = `radial-gradient(circle closest-side, #000 ${((RING_IN + 0.5 * size) / reach) * 100}%, transparent 100%)`;
  return (
    <svg
      aria-hidden
      viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`}
      className="pointer-events-none absolute left-1/2 top-1/2 -z-[5] -translate-x-1/2 -translate-y-1/2"
      style={{
        width: `${reach * 100}%`,
        opacity: outside ? OUTSIDE : INSIDE,
        color: outside ? 'hsl(36 8% 52%)' : 'hsl(36 20% 60%)',
        maskImage: fade,
        WebkitMaskImage: fade,
      }}
    >
      <g fill="none" stroke="currentColor" strokeWidth={0.012} strokeLinejoin="round">
        {all.map((s, i) => (
          <path key={i} d={s.d} className={intro ? 'stone-in' : undefined} style={intro ? { animationDelay: `${delay.get(i)}ms` } : undefined} />
        ))}
      </g>
    </svg>
  );
}
