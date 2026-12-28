// node design/larger-window/check.js: every layout has each of the 196 questions once, and all 14 categories.
require('./layouts.js');
let bad = 0;
for (const L of LAYOUTS) {
  const g = L.make(), panes = g.pieces.filter((p) => p.kind === 'pane'), qs = panes.map((p) => p.q).sort((a, b) => a - b);
  const petals = new Set(g.pieces.filter((p) => p.kind === 'petal').map((p) => p.cat.name));
  const finite = g.pieces.every((p) => p.pts.flat().every(Number.isFinite));
  const inside = g.pieces.every((p) => p.pts.every(([x, y]) => x >= 0 && y >= 0 && x <= g.w && y <= g.h));
  const ok = qs.length === 196 && qs.every((q, i) => q === i + 1) && petals.size === 14 && finite && inside;
  if (!ok) bad++;
  const w = panes.map(paneWidth);
  console.log(ok ? 'ok  ' : 'FAIL', L.key, L.name, `${qs.length} panes, ${petals.size} categories, ${g.w}x${g.h}, pane width ${Math.min(...w).toFixed(1)} to ${Math.max(...w).toFixed(1)}`);
}
process.exit(bad ? 1 : 0);
