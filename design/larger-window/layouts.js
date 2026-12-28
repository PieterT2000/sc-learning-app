// The five layouts for the Larger Catechism's window. Works in a browser (window.LAYOUTS) and in node (check.js).
(function (root) {
  const TAU = 2 * Math.PI, N = 196;
  // From lib/questionSets.ts.
  const CATS = [
    ['Introduction', 1, 5], ['God', 6, 11], ['Decrees, creation and providence', 12, 20], ['The Fall', 21, 29],
    ['The covenant of grace', 30, 35], ['Christ the Mediator', 36, 56], ['The Church', 57, 64], ['Benefits in this life', 65, 81], ['Glory', 82, 90],
    ['Moral Law', 91, 98], ['Ten Commandments', 99, 152], ['Faith, repentance and the Word', 153, 160], ['Sacraments', 161, 177], ['Prayer', 178, 196],
  ].map(([name, from, to], i) => ({ name, from, to, i }));
  const D1 = CATS.slice(0, 9), D2 = CATS.slice(9);

  /* Outlines: closed lists of points, clockwise from the top middle. Two outlines made by the same
     function have matching points, so a pane runs from a stretch of one to the same stretch of the other. */
  const rect = (cx, cy, w, h) => [[0, -h], [w, -h], [w, h], [-w, h], [-w, -h], [0, -h]].map(([x, y]) => [cx + x, cy + y]);
  const oval = (cx, cy, rx, ry, n = 360) => Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.sin(i / n * TAU), cy - ry * Math.cos(i / n * TAU)]);
  const octagon = (cx, cy, a) => { // a: from the centre to the middle of a side
    const R = a / Math.cos(Math.PI / 8), c = Array.from({ length: 8 }, (_, k) => { const t = (k + .5) * TAU / 8; return [cx + R * Math.sin(t), cy - R * Math.cos(t)]; });
    return [[cx, cy - a], ...c, [cx, cy - a]];
  };
  const arch = (cx, top, bottom, r) => { // round-headed light
    const cy = top + r, p = [];
    for (let i = 0; i <= 60; i++) p.push([cx + r * Math.sin(i / 60 * TAU / 4), cy - r * Math.cos(i / 60 * TAU / 4)]);
    p.push([cx + r, bottom], [cx - r, bottom]);
    for (let i = 60; i >= 0; i--) p.push([cx - r * Math.sin(i / 60 * TAU / 4), cy - r * Math.cos(i / 60 * TAU / 4)]);
    return p;
  };
  /** How far round each point of the outline is, 0 to 1. */
  const measure = (p) => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return l.map((x) => x / l.at(-1)); };
  /** The points of outline p between t0 and t1, with t measured on the outer outline. */
  function stretch(p, m, t0, t1) {
    const at = (t) => { let i = m.findIndex((x) => x >= t - 1e-9); if (i < 1) i = 1; const f = (t - m[i - 1]) / (m[i] - m[i - 1] || 1); return [0, 1].map((k) => p[i - 1][k] + (p[i][k] - p[i - 1][k]) * f); };
    return [at(t0), ...p.filter((_, i) => m[i] > t0 + 1e-6 && m[i] < t1 - 1e-6), at(t1)];
  }
  const band = (outer, inner, t0, t1) => { const m = measure(outer); return [...stretch(outer, m, t0, t1), ...stretch(inner, m, t0, t1).reverse()]; };
  const even = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

  /** A ring of panes for questions from..to; ts are the dividing lines, evenly spaced unless given. */
  const ring = (outer, inner, from, to, ts = even(to - from + 1)) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ kind: 'pane', q: from + i, pts: band(outer, inner, ts[i], ts[i + 1]) }));
  /** Petals beside a ring, each spanning exactly its own questions. */
  const petals = (cats, outer, inner, ts) => cats.map((c) => ({ kind: 'petal', cat: c, pts: band(outer, inner, ts[c.from - cats[0].from], ts[c.to - cats[0].from + 1]) }));
  const centre = (cx, cy, r, from, to) => ({ kind: 'centre', from, to, cx, cy, r, pts: oval(cx, cy, r, r, 72).slice(0, -1) });
  const plain = (pts) => ({ kind: 'plain', pts });

  /* A. Rectangle: 40 panes across and 58 down, so every corner falls on a dividing line. */
  function rectangle() {
    const w = 320, h = 464, f = 9, W = w / 2 - f, H = h / 2 - f, cx = w / 2, cy = h / 2, T = 24;
    const ts = []; // even on each side; corners land between panes
    const P = 4 * W + 4 * H, side = (n, a, len) => { for (let i = 0; i < n; i++) ts.push((a + len * i / n) / P); };
    side(20, 0, W); side(58, W, 2 * H); side(40, W + 2 * H, 2 * W); side(58, 3 * W + 2 * H, 2 * H); side(20, 3 * W + 4 * H, W); ts.push(1);
    const out = rect(cx, cy, W, H), mid = rect(cx, cy, W - T, H - T), pet = rect(cx, cy, W - T - 5, H - T - 5);
    // The petals run from the rectangle in to a circle; match the circle's points to the rectangle's dividing lines.
    const m = measure(out), circ = (t) => { const [p] = stretch(pet, m, t, t); const a = Math.atan2(p[0] - cx, cy - p[1]); return [cx + 50 * Math.sin(a), cy - 50 * Math.cos(a)]; };
    const petal = (c) => { const t0 = ts[c.from - 1], t1 = ts[c.to], n = 24; return { kind: 'petal', cat: c, pts: [...stretch(pet, m, t0, t1), ...Array.from({ length: n + 1 }, (_, i) => circ(t1 + (t0 - t1) * i / n))] }; };
    return { w, h, frame: rect(cx, cy, w / 2, h / 2), glass: out, broad: [mid, pet], pieces: [...ring(out, mid, 1, N, ts), ...CATS.map(petal), centre(cx, cy, 45, 1, N)] };
  }

  /* B. Octagon: Division 1 inside, Division 2 round it, each question ring beside its own petals. */
  function octagonal() {
    const s = 344, c = s / 2;
    const o = (a) => octagon(c, c, a);
    const ts = (perSide) => { // panes on each side, starting half way along the top one
      const t = []; let k0 = 0;
      for (let k = 0; k <= 8; k++) {
        const n = k === 0 || k === 8 ? perSide[0] / 2 : perSide[k], len = k === 0 || k === 8 ? 1 / 16 : 1 / 8;
        for (let i = 0; i < n; i++) t.push(k0 + len * i / n);
        k0 += len;
      }
      return [...t, 1];
    };
    const t2 = ts([14, 13, 13, 13, 14, 13, 13, 13]), t1 = ts([12, 11, 11, 11, 12, 11, 11, 11]);
    return { w: s, h: s, frame: o(c), glass: o(c - 9), broad: [o(139), o(135), o(107), o(103), o(80), o(76)],
      pieces: [...ring(o(c - 9), o(139), 91, 196, t2), ...petals(D2, o(135), o(107), t2), ...ring(o(103), o(80), 1, 90, t1), ...petals(D1, o(76), o(36), t1), centre(c, c, 33, 1, N)] };
  }

  /* C. Oval: the Shorter's plan stretched, one ring of questions and one ring of petals. */
  function ovalOne() {
    const w = 336, h = 470, cx = w / 2, cy = h / 2, o = (d) => oval(cx, cy, cx - d, cy - d), ts = even(N);
    // Every outline is measured against the outermost one, so petals line up with their panes.
    const T = o(9);
    const m = measure(T), pet = (c) => ({ kind: 'petal', cat: c, pts: [...stretch(o(39), m, ts[c.from - 1], ts[c.to]), ...stretch(oval(cx, cy, 50, 50), m, ts[c.from - 1], ts[c.to]).reverse()] });
    return { w, h, frame: o(0), glass: T, broad: [o(34), o(39)], pieces: [...ring(T, o(34), 1, N, ts), ...CATS.map(pet), { ...centre(cx, cy, 45, 1, N), pts: oval(cx, cy, 45, 45, 72).slice(0, -1) }] };
  }

  /* D. Two circles in an oval, reworked: each circle holds a whole division; the space round them is plain glass. */
  function twoCircles() {
    const w = 344, h = 560, cx = w / 2, cy = h / 2, R = 126, frame = oval(cx, cy, w / 2, h / 2), glass = oval(cx, cy, w / 2 - 9, h / 2 - 9), pieces = [], broad = [];
    // Plain panes fan out behind the circles.
    const fan = 28, m = measure(glass), point = Array.from(glass, () => [cx, cy]);
    for (let i = 0; i < fan; i++) pieces.push(plain([...stretch(glass, m, i / fan, (i + 1) / fan), ...stretch(point, m, i / fan, (i + 1) / fan).slice(0, 1)]));
    for (const [y, cats] of [[cy - R, D1], [cy + R, D2]]) {
      const from = cats[0].from, to = cats.at(-1).to, ts = even(to - from + 1), o = (r) => oval(cx, y, r, r);
      broad.push(o(R), o(R - 5), o(R - 31), o(R - 36));
      pieces.push({ kind: 'back', pts: o(R) }, ...ring(o(R - 5), o(R - 31), from, to, ts), ...petals(cats, o(R - 36), o(38), ts), centre(cx, y, 34, from, to));
    }
    return { w, h, frame, glass, broad, pieces };
  }

  /* E. Two tablets: a round-headed light for each division, categories stacked inside in reading order. */
  function tablets() {
    const w = 336, h = 440, f = 9, r = (w - 2 * f - 8) / 4, bottom = h - f, pieces = [], broad = [];
    const T = 23, head = 74; // head: where the stack of categories starts, under the curve
    pieces.push(plain([[f, f], [w - f, f], [w - f, h - f], [f, h - f]]));
    for (const [cx, cats] of [[f + r, D1], [w - f - r, D2]]) {
      const from = cats[0].from, to = cats.at(-1).to, n = to - from + 1;
      const o = (d) => arch(cx, f + d, bottom - d, r - d);
      const ts = even(n);
      broad.push(o(0), o(T), o(T + 4));
      pieces.push({ kind: 'back', pts: o(0) }, ...ring(o(0), o(T), from, to, ts));
      const x0 = cx - (r - T - 4), x1 = cx + (r - T - 4), y1 = bottom - T - 4, y0 = f + head;
      const top = o(T + 4).filter(([, y]) => y <= f + r);
      // The curve at the top is the division's own piece; the categories share the rest by size.
      pieces.push({ kind: 'centre', from, to, cx, cy: f + 53, r: 20, pts: [...top.slice(0, top.length / 2), [x1, y0], [x0, y0], ...top.slice(top.length / 2)] });
      let y = y0; for (const c of cats) { const d = (y1 - y0) * (c.to - c.from + 1) / n; pieces.push({ kind: 'petal', cat: c, pts: [[x0, y], [x1, y], [x1, y + d], [x0, y + d]] }); y += d; }
    }
    return { w, h, frame: [[0, 0], [w, 0], [w, h], [0, h]], glass: [[f, f], [w - f, f], [w - f, h - f], [f, h - f]], broad, pieces };
  }

  root.LAYOUTS = [
    { key: 'A', name: 'Rectangle', why: 'Tests a tall window with one border of questions. 40 panes across and 58 down, so the corners fall between panes. Categories fan out from the centre, each beside its own questions.', make: rectangle },
    { key: 'B', name: 'Octagon', why: 'Tests showing the two divisions as layers: what we are to believe on the inside, what we are to do built round it. Each has its own ring of questions and its own categories.', make: octagonal },
    { key: 'C', name: 'Oval', why: 'Tests staying closest to the Shorter’s window: the same plan, stretched. One ring of questions, one ring of categories, one centre.', make: ovalOne },
    { key: 'D', name: 'Oval with two circles', why: 'Tests your two-circle idea with the numbering made simple: each circle holds a whole division, so categories sit beside their own questions. The glass round the circles is plain and holds no questions.', make: twoCircles },
    { key: 'E', name: 'Two tablets', why: 'A rectangle holding two round-headed lights, like the tables of the law. One division each, with its categories stacked in reading order.', make: tablets },
  ];
  root.CATS = CATS;
  root.paneWidth = (p) => { // width across the middle: area divided by depth
    const a = Math.abs(p.pts.reduce((s, [x, y], i) => { const [u, v] = p.pts[(i + 1) % p.pts.length]; return s + x * v - u * y; }, 0)) / 2;
    const n = p.pts.length, mid = (i, j) => [(p.pts[i][0] + p.pts[j][0]) / 2, (p.pts[i][1] + p.pts[j][1]) / 2];
    const h = n / 2, A = mid(0, h - 1), B = mid(n - 1, h);
    return a / Math.hypot(A[0] - B[0], A[1] - B[1]);
  };
})(typeof window === 'undefined' ? globalThis : window);
