/**
 * The maths behind the Catechism page's zoomable grid (components/CatechismScreen.tsx):
 * where the boxes go, how far the grid may be moved and zoomed, and the stretch
 * past those limits that springs back on release. No React and no DOM here.
 *
 * The grid is drawn at full size at (PAD_X, PAD_TOP) and moved with
 * `translate(x, y) scale(s)` from its top-left corner. At s = 1, x = y = 0 the
 * boxes fill the page.
 */

export const GAP = 8; // between boxes
export const PAD_X = 16; // page edge to grid, at full size
export const PAD_TOP = 80; // under the title, at full size
export const PAD_FOOT = 64; // under the grid for the hint, at full size
// Zoomed in, the grid may go closer to the edges, and stops above "Tap to zoom out".
const ZOOMED_X = 4;
const ZOOMED_TOP = 70;
const ZOOMED_FOOT = 130;
export const MAX_ZOOM = 8;

export interface Layout {
  cols: number;
  rows: number;
  /** box width and height */
  cw: number;
  ch: number;
  /** whole grid width and height */
  gw: number;
  gh: number;
}

/** Camera: the grid's move and zoom, and how far the open question has grown (0 to 1). */
export interface Cam {
  x: number;
  y: number;
  s: number;
  p: number;
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** 0 below a, 1 above b, an S-curve between. */
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Starts at full speed and settles gently, for every move of the grid. */
export const easeOut = (t: number) => 1 - (1 - t) ** 4;
/** How far something dragged `over` past a limit actually moves: less and less, never more than `dim`. */
export const rubber = (over: number, dim: number) => dim * (1 - 1 / ((over * 0.55) / dim + 1));

/** Boxes that fill the page: the column count whose boxes come out closest to square, then stretched to fit.
 * A phone takes about 8 columns; a wide screen up to 16. */
export function layout(count: number, w: number, h: number): Layout {
  let best: Layout | null = null;
  for (let cols = 6; cols <= 16; cols++) {
    const rows = Math.ceil(count / cols);
    const cw = (w - 2 * PAD_X - (cols - 1) * GAP) / cols;
    const ch = (h - PAD_TOP - PAD_FOOT - (rows - 1) * GAP) / rows;
    if (!best || Math.abs(Math.log(ch / cw)) < Math.abs(Math.log(best.ch / best.cw))) {
      best = { cols, rows, cw, ch, gw: w - 2 * PAD_X, gh: h - PAD_TOP - PAD_FOOT };
    }
  }
  return best!;
}

/** Top-left of box `id` (from 1) inside the grid. */
export const boxAt = (g: Layout, id: number) => ({
  left: ((id - 1) % g.cols) * (g.cw + GAP),
  top: Math.floor((id - 1) / g.cols) * (g.ch + GAP),
});

/** The range of x and y allowed at zoom s. A grid narrower than the page is centred. */
export function bounds(g: Layout, w: number, h: number, s: number) {
  const k = clamp01(s - 1); // full size → zoomed margins over the first doubling
  const side = mix(PAD_X, ZOOMED_X, k);
  const top = mix(PAD_TOP, ZOOMED_TOP, k);
  const foot = mix(PAD_FOOT, ZOOMED_FOOT, k);
  let x0 = w - side - PAD_X - g.gw * s;
  let x1 = side - PAD_X;
  let y0 = h - foot - PAD_TOP - g.gh * s;
  let y1 = top - PAD_TOP;
  if (x0 > x1) x0 = x1 = (x0 + x1) / 2;
  if (y0 > y1) y0 = y1 = (y0 + y1) / 2;
  return { x0, x1, y0, y1 };
}

/** Zoom to s keeping the grid point under screen point (px, py) where it is. */
export function zoomAbout(c: Cam, px: number, py: number, s: number): Cam {
  return {
    ...c,
    s,
    x: px - PAD_X - ((px - PAD_X - c.x) / c.s) * s,
    y: py - PAD_TOP - ((py - PAD_TOP - c.y) / c.s) * s,
  };
}

/** The nearest camera inside the limits: where the grid springs back to. */
export function settle(g: Layout, w: number, h: number, c: Cam): Cam {
  const s = Math.min(MAX_ZOOM, Math.max(1, c.s));
  const z = s === c.s ? c : zoomAbout(c, w / 2, h / 2, s);
  const b = bounds(g, w, h, s);
  return { ...z, x: Math.min(b.x1, Math.max(b.x0, z.x)), y: Math.min(b.y1, Math.max(b.y0, z.y)) };
}

/**
 * The camera during a drag or pinch. `start` is the camera when the fingers
 * landed at (mx0, my0); they are now at (mx, my), `ratio` times as far apart.
 * Past the limits the grid follows less and less, ready to spring back.
 */
export function stretch(g: Layout, w: number, h: number, start: Cam, mx0: number, my0: number, mx: number, my: number, ratio: number): Cam {
  let s = start.s * ratio;
  if (s < 1) s = 1 - rubber(1 - s, 0.5);
  else if (s > MAX_ZOOM) s = MAX_ZOOM + rubber(s - MAX_ZOOM, 2);
  const z = zoomAbout(start, mx0, my0, s);
  let x = z.x + (mx - mx0);
  let y = z.y + (my - my0);
  const b = bounds(g, w, h, s);
  x = x < b.x0 ? b.x0 - rubber(b.x0 - x, w) : x > b.x1 ? b.x1 + rubber(x - b.x1, w) : x;
  y = y < b.y0 ? b.y0 - rubber(b.y0 - y, h) : y > b.y1 ? b.y1 + rubber(y - b.y1, h) : y;
  return { ...start, x, y, s };
}

/**
 * A point between two cameras, for animating. Zoom changes at an even pace
 * (by ratio, not by amount) and the middle of the page travels in a straight line.
 */
export function between(a: Cam, b: Cam, t: number, w: number, h: number): Cam {
  const s = Math.exp(mix(Math.log(a.s), Math.log(b.s), t));
  const cx = mix((w / 2 - PAD_X - a.x) / a.s, (w / 2 - PAD_X - b.x) / b.s, t);
  const cy = mix((h / 2 - PAD_TOP - a.y) / a.s, (h / 2 - PAD_TOP - b.y) / b.s, t);
  return { s, x: w / 2 - PAD_X - cx * s, y: h / 2 - PAD_TOP - cy * s, p: mix(a.p, b.p, t) };
}
