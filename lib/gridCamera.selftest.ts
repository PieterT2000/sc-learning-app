/**
 * Checks for the Catechism grid's maths (gridCamera.ts). Run with:
 *
 *   npm run test:camera
 */
import assert from 'node:assert/strict';
import { bounds, layout, outlinePath, settle, stretch, between } from './gridCamera';

const W = 375;
const H = 812;
const g = layout(107, W, H);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);

// The boxes are square, and fill the page's width or height without going over.
close(g.cw, g.ch);
close(g.gw, g.cols * g.cw + (g.cols - 1) * 12);
close(g.gh, g.rows * g.ch + (g.rows - 1) * 12);
assert.ok(g.gw <= W - 32 + 1e-6 && g.gh <= H - 80 - 64 + 1e-6);
assert.ok(Math.abs(g.gw - (W - 32)) < 1e-6 || Math.abs(g.gh - (H - 80 - 64)) < 1e-6);
assert.ok(g.cols * g.rows >= 107 && (g.cols - 1) * g.rows < 107 + g.rows);

// A category's outline: one box, one row, and one that runs over several rows (steps in and out).
assert.equal((outlinePath(g, 1, 1, 2, 5, 1).match(/Q/g) || []).length, 4);
assert.equal((outlinePath(g, 2, 3, 2, 5, 1).match(/Q/g) || []).length, 4);
assert.equal((outlinePath(g, 3, 3 + 2 * g.cols, 2, 5, 1).match(/Q/g) || []).length, 8);
assert.equal((outlinePath(g, g.cols, g.cols + 1, 2, 5, 1).match(/M/g) || []).length, 2);

// At full size the grid can't move: its only place is where it's drawn.
assert.deepEqual(bounds(g, W, H, 1), { x0: 0, x1: 0, y0: 0, y1: 0 });

// Dragging at full size stretches, less than the finger moves, and springs back.
const full = { x: 0, y: 0, s: 1, p: 0 };
const dragged = stretch(g, W, H, full, 100, 100, 200, 100, 1);
assert.ok(dragged.x > 0 && dragged.x < 100);
assert.deepEqual(settle(g, W, H, dragged), full);

// Pinching out past full size shrinks a little, and springs back to full size.
const pinched = stretch(g, W, H, full, 180, 400, 180, 400, 0.5);
assert.ok(pinched.s < 1 && pinched.s > 0.5);
assert.deepEqual(settle(g, W, H, pinched), full);

// Zoomed in, a drag inside the limits follows the finger exactly.
const zoomed = settle(g, W, H, { x: -300, y: -300, s: 3, p: 0 });
const moved = stretch(g, W, H, zoomed, 100, 100, 110, 95, 1);
close(moved.x, zoomed.x + 10);
close(moved.y, zoomed.y - 5);

// Animation starts and ends exactly on the two cameras.
const a = between(full, zoomed, 0, W, H);
const b = between(full, zoomed, 1, W, H);
close(a.x, 0); close(a.s, 1); close(b.x, zoomed.x); close(b.y, zoomed.y); close(b.s, 3);

console.log('all camera checks passed');
