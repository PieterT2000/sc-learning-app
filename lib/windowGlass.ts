/**
 * Draws the stained-glass window live with WebGL (design/window/looks.html, style C · Pale,
 * and design/window/coins.html). The outer ring has a pane per question, clockwise from the
 * top; the petals are the nine categories; the centre is clear glass until every question has
 * a medal, then a coin of the lowest medal with its Reformation symbol struck in relief.
 *
 * ponytail: the sky is always a light-cloud day and there is no rain; time of day and weather
 * come with their own design step (design/window/design-plan.md, steps 4 and 5).
 */
import { lowestMedal, questionMark, type Mark, type ProgressState } from './progressStore';
import { questionSets } from './questionSets';
import { catechism, inCatechism, type CatechismId } from './catechism';
import { OCT, panesIn, SIDES } from './octagonWindow';

/** The current catechism's questions, petals (its categories) and petal pieces (its sections; the Larger's octagon has whole petals, so its categories again). */
export const total = () => questionSets()[0].to;
export const categories = () => questionSets().filter((s) => s.level === 2);
export const sections = () => (isOctagon() ? categories() : questionSets().filter((s) => s.level === 3));
// Where each piece's progress sits in the 256-wide texture: the panes from 0, then the petals, the centre and the petal pieces.
// For the Shorter Catechism these are 110, 120 and 128.
const slots = () => {
  const cat0 = total() + 3, centre = cat0 + categories().length + 1;
  return { cat0, centre, sec0: centre + 8 };
};

/** Every question from `from` to `to` is picked: its petal piece (or the centre, for every question) lights up and is outlined. */
export function covers(selected: ReadonlySet<number> | undefined, { from, to }: { from: number; to: number }): boolean {
  if (!selected?.size) return false;
  for (let id = from; id <= to; id++) if (!selected.has(id)) return false;
  return true;
}

/** Radii as a fraction of the window's radius: the centre, the ring between petals and panes, and the outer lead band. */
export const RADII = { centre: 0.175, petalsMid: 0.4, petalsOut: 0.585, panesIn: 0.612, panesOut: 0.94 };

// hue 0-360, saturation and lightness 0-100, to red, green, blue 0-1
function hsl(h: number, s: number, l: number) {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
}
/** The approved medal glass colours. The coins take their metal from these too. */
const MEDALS = { bronze: hsl(18, 33, 44), silver: hsl(199, 13, 64), gold: hsl(46, 37, 47) };

/** The Larger Catechism's window is an octagon (lib/octagonWindow.ts); the Shorter's is round. */
const isOctagon = () => catechism === 'larger';

/** A number as the shader needs it, always with a decimal point. */
const fl = (n: number) => n.toFixed(4);

/** The octagon's pieces, from the numbers in lib/octagonWindow.ts. */
const octagonGeo = ({ cat0, centre }: { cat0: number; centre: number }, nc: number) => {
  const n1 = panesIn(SIDES.ring1);
  /** A ring of panes, or of petals, between distances a and b. `first` is how many questions come before the ring. */
  const layer = (kind: 'panes' | 'petals', [a, b]: readonly [number, number], [top, other]: readonly [number, number], first: number) => `
  if (r >= ${fl(a)} && r <= ${fl(b)}) {
    vec2 fw = along(p, ${fl(top)}, ${fl(other)});
    float f = fw.x + ${fl(first)}, dA = 1., ends = min(r - ${fl(a)}, ${fl(b)} - r);
    ${kind === 'panes'
      ? 'h.id = floor(f); dA = min(fract(f), 1. - fract(f))*fw.y;'
      : `for (int i = 0; i < ${nc}; i++) { if (f >= cb[i] && f < cb[i+1]) { h.id = ${cat0}. + float(i); dA = min(f - cb[i], cb[i+1] - f)*fw.y; } }`}
    h.g = grade(h.id); h.sel = cell(h.id).g;
    h.lead = min(dA, ends*1.6); h.blob = length(vec2(dA, ends));
    return h;
  }`;
  return `
// Which way the side of the octagon that p is on faces.
vec2 facing(vec2 p){ float k = floor(atan(p.x, p.y)/(TAU/8.) + .5)*TAU/8.; return vec2(sin(k), cos(k)); }
// How many panes round from the top p is, in a ring with \`top\` panes on the top and bottom sides and \`other\` on the rest;
// and how wide a pane is there.
vec2 along(vec2 p, float top, float other){
  float a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float k = floor(a/(TAU/8.) + .5), ang = k*TAU/8.;
  vec2 n = vec2(sin(ang), cos(ang));
  float r = dot(p, n), len = 2.*r*${fl(Math.tan(Math.PI / 8))};
  float u = clamp(dot(p, vec2(n.y, -n.x))/max(len, 1e-4) + .5, 0., .99999);   // 0 to 1 along the side
  float count = (k == 0. || k == 4. || k == 8.) ? top : other;
  float before = k == 0. ? -top*.5 : top*.5 + (k - 1.)*other + (k > 4. ? top - other : 0.);
  return vec2(max(before + u*count, 0.), len/count*r/max(length(p), 1e-4));
}
Hit geo(vec2 p){
  Hit h; h.metal = 0.; h.lead = 1.; h.blob = 1.; h.id = -1.; h.g = 0.; h.x = 0.; h.ring = 0.; h.sel = 0.; h.o = vec2(0.); h.coin = 0.;
  float r = edgeR(p);
  if (r > ${fl(OCT.panes2[1])}) { h.metal = 1.; h.o = p - facing(p); h.x = (r - ${fl(OCT.panes2[1])})/${fl(1 - OCT.panes2[1])}; return h; }
${layer('panes', OCT.panes2, SIDES.ring2, n1)}${layer('petals', OCT.petals2, SIDES.ring2, n1)}${layer('panes', OCT.panes1, SIDES.ring1, 0)}${layer('petals', OCT.petals1, SIDES.ring1, 0)}
  if (r > ${fl(OCT.centre)}) {   // the broad lead between the layers
    vec2 b = r > ${fl(OCT.petals2[1])} ? vec2(${fl(OCT.petals2[1])}, ${fl(OCT.panes2[0])}) : r > ${fl(OCT.panes1[1])} ? vec2(${fl(OCT.panes1[1])}, ${fl(OCT.petals2[0])}) : vec2(${fl(OCT.petals1[1])}, ${fl(OCT.panes1[0])});
    h.metal = 1.; h.ring = 1.; h.o = p - facing(p); h.x = (r - b.x)/(b.y - b.x); return h;
  }
  // the centre is clear glass until every question has a medal, then a coin set in the clear glass
  h.id = ${centre}.; h.sel = cell(${centre}.).g; h.lead = (${fl(OCT.centre)} - r)*1.6;
  float g = grade(${centre}.);
  if (g > 1.5) {
    if (length(p) < BOSS) { h.coin = 1.; h.g = g; }
    else h.lead = min(h.lead, length(p) - BOSS);
  }
  return h;
}`;
};
/**
 * The octagon builds itself from the middle out, a layer at a time: the broad lead first, then the centre, and
 * each division's petals and panes, clockwise from the top.
 */
const octagonAssemble = (nc: number) => {
  const n1 = panesIn(SIDES.ring1), n2 = panesIn(SIDES.ring2);
  /** Each piece starts at `from` plus its share of `spread`, and takes .2 to land. */
  const layer = (kind: 'panes' | 'petals', [a, b]: readonly [number, number], [top, other]: readonly [number, number], first: number, count: number, from: number, spread: number) => `
  f = along(p, ${fl(top)}, ${fl(other)}).x;
  ${kind === 'petals' ? `for (int i = 0; i < ${nc}; i++) { if (f + ${fl(first)} >= cb[i] && f + ${fl(first)} < cb[i+1]) lo = cb[i] - ${fl(first)}; }` : 'lo = floor(f);'}
  k = (build - (${fl(from)} + lo/${fl(count)}*${fl(spread)}))/.2; e = ease(k); rs = r - (1.-e)*.07;
  if (k > 0. && rs >= ${fl(a)} && rs <= ${fl(b)}) { fade = e; flash = sin(clamp(k, 0., 1.)*3.1416)*.14; return p*rs/r; }`;
  return `
vec2 assemble(vec2 p, out float fade, out float flash){
  float r = max(edgeR(p), 1e-4), f, k, e, rs, lo = 0.;
  fade = 0.; flash = 0.;
  // The broad lead comes first and stays in front of the pieces sliding in.
  k = build/.18; e = ease(k); rs = r/(1.06 - .06*e);
  if (k > 0. && ((rs > ${fl(OCT.petals1[1])} && rs < ${fl(OCT.panes1[0])}) || (rs > ${fl(OCT.panes1[1])} && rs < ${fl(OCT.petals2[0])}) || (rs > ${fl(OCT.petals2[1])} && rs < ${fl(OCT.panes2[0])}))) { fade = e; return p*rs/r; }
  if (r > ${fl(OCT.panes2[1])}) { fade = 1.; return p; }   // the outer edge is there from the start, round the sky
${layer('panes', OCT.panes2, SIDES.ring2, n1, n2, 0.5, 0.3)}${layer('petals', OCT.petals2, SIDES.ring2, n1, n2, 0.4, 0.15)}${layer('panes', OCT.panes1, SIDES.ring1, 0, n1, 0.2, 0.25)}${layer('petals', OCT.petals1, SIDES.ring1, 0, n1, 0.1, 0.15)}
  k = (build - .05)/.2; e = ease(k); rs = r/(.4 + .6*e);
  if (k > 0. && rs < ${fl(OCT.centre)}) { fade = e; return p*rs/r; }
  return p;
}`;
};

const VS = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }';
const fragmentShader = (n = total(), nc = categories().length, ns = sections().length, { cat0, centre, sec0 } = slots(), octagon = isOctagon()) => `
precision highp float;
varying vec2 vUv;
uniform vec2 res, tilt; uniform float t, anySel, build;
uniform sampler2D prog, emblem;
uniform float cb[${nc + 1}], sb[${ns + 1}];
uniform vec3 mB, mS, mG;

const float TAU = 6.2831853;
const float FI = ${RADII.panesOut}, RI0 = ${RADII.petalsOut}, RI1 = ${RADII.panesIn}, BOSS = ${RADII.centre};
// style C · Pale
const vec3 leadC = vec3(.490, .502, .525), oxideC = vec3(.788, .796, .776), clearC = vec3(.969, .973, .957);
const float lw = .007, age = 1.25, mottle = .6, paint = .25, wavy = .55;
// a day with light cloud
const vec3 skyTop = vec3(.247, .525, .839), skyBot = vec3(.749, .878, .969), sunCol = vec3(1., .965, .863);
const vec3 cloudL = vec3(1.), cloudD = vec3(.718, .769, .824);
const vec2 sunPos = vec2(.34, .45); const float sunAmt = .7, cover = .5;
// ponytail: tuned by eye; lower SKY_ZOOM to zoom in further, raise SKY_SHIFT for more depth
const float SKY_ZOOM = .75, SKY_SHIFT = .3;
vec2 LD2;   // where the light comes from; it moves as the window tilts
// How far out a point is: 1 at the window's outer edge.
float edgeR(vec2 p){ ${octagon ? 'p = abs(p); return max(max(p.x, p.y), (p.x + p.y)*.70710678);' : 'return length(p);'} }

float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h11(float x){ return fract(sin(x*127.1)*43758.5453); }
// The random value at each corner of the noise grid. Cells that share a corner must get exactly the
// same one, or the clouds break into square patches. Some phone chips work h21 out with different
// rounding in each cell, so this uses whole numbers only, which floats hold exactly.
float mod289(float x){ return x - 289.*floor((x + .5)/289.); }
float perm(float x){ return mod289((x*34. + 1.)*x); }
float corner(vec2 i){ return perm(perm(mod289(i.x)) + mod289(i.y))/289.; }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(corner(i), corner(i+vec2(1,0)), f.x), mix(corner(i+vec2(0,1)), corner(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= .5; } return v; }
vec4 cell(float i){ return texture2D(prog, vec2((i+.5)/256., .5)); }
float grade(float i){ return floor(cell(i).r*255./60. + .5); }

vec3 medal(float g){ return g < 2.5 ? mB : g < 3.5 ? mS : mG; }

vec3 sky(vec2 q){
  // Zoomed in a little, so the sky can slide well behind the still window as it tilts without showing its edge.
  q = q*SKY_ZOOM - tilt*SKY_SHIFT;
  vec3 c = mix(skyBot, skyTop, smoothstep(-1., 1.1, q.y));
  float sd = length(q - sunPos);
  c += sunCol*sunAmt*(exp(-sd*sd*3.)*.45 + exp(-sd*sd*60.)*.9);
  vec2 cq = q*vec2(1.1, 2.4) + vec2(t*.012, 0.);
  float cl = fbm(cq*1.7);
  float cv = smoothstep(.62 - cover*.42, .80 - cover*.42, cl);
  float shade = smoothstep(.35, .85, fbm(cq*1.7 + vec2(.0, .22)));
  return mix(c, mix(cloudL, cloudD, shade), cv*min(1., .55 + cover));
}

// What a point is: broad lead (metal = 1) or glass with its nearest thin lead, solder joint, piece id and whether it is picked.
struct Hit { float metal; float lead; float blob; float id; float g; float x; float ring; float sel; vec2 o; float coin; };
${octagon ? octagonGeo({ cat0, centre }, nc) : `Hit geo(vec2 p){
  Hit h; h.metal = 0.; h.lead = 1.; h.blob = 1.; h.id = -1.; h.g = 0.; h.x = 0.; h.ring = 0.; h.sel = 0.; h.o = vec2(0.); h.coin = 0.;
  float r = length(p), a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float s = TAU/${n}., f = a/s;
  if (r > FI) { h.metal = 1.; h.x = (r-FI)/(1.-FI); return h; }
  if (r > RI0 && r < RI1) { h.metal = 1.; h.ring = 1.; h.x = (r-RI0)/(RI1-RI0); return h; }
  if (r >= RI1) {
    float idx = floor(f); h.id = idx; h.g = grade(idx); h.sel = cell(idx).g;
    float fr = fract(f), dA = min(fr, 1.-fr)*s*r;
    h.lead = min(dA, min(r-RI1, FI-r)*1.6);
    h.blob = min(length(vec2(dA, FI-r)), length(vec2(dA, r-RI1)));
    return h;
  }
  if (r >= BOSS) {
    float ci = 0., lo = 0., hi = ${n}.;
    for (int i = 0; i < ${nc}; i++) { if (f >= cb[i] && f < cb[i+1]) { ci = float(i); lo = cb[i]; hi = cb[i+1]; } }
    float dB = min(f-lo, hi-f)*s*r;
    h.id = ${cat0}. + ci; h.g = grade(${cat0}. + ci); h.sel = cell(${cat0}. + ci).g;
    // the outer half of each petal is cut into the category's sections; the inner half is whole
    float mid = ${RADII.petalsMid}, dArc = abs(r - mid), dc = 1., si = 0.;
    if (r > mid) {
      float slo = 0., shi = ${n}.;
      for (int i = 0; i < ${ns}; i++) { if (f >= sb[i] && f < sb[i+1]) { si = float(i); slo = sb[i]; shi = sb[i+1]; } }
      dc = min(f-slo, shi-f)*s*r;
      h.g = grade(${sec0}. + si);                  // a section shows its own lowest medal
      h.sel = max(h.sel, cell(${sec0}. + si).g);   // a section picked on its own
    }
    h.lead = min(min(min(dArc, dc), dB), min(r-BOSS, RI0-r)*1.6);
    h.blob = min(length(vec2(dc, dArc)), length(vec2(dc, RI0-r)));
    h.blob = min(h.blob, length(vec2(dB, dArc)));
    h.id += si*.013 + (r > mid ? .5 : 0.);
    return h;
  }
  // the centre is clear glass until every question has a medal, then a coin
  h.id = ${centre}.; h.g = grade(${centre}.); h.sel = cell(${centre}.).g; if (h.g < 1.5) h.g = 0.; else h.coin = 1.;
  h.lead = (BOSS - r)*1.6;
  return h;
}`}

// While anything is picked, the rest of the glass fades back.
vec3 dim(vec3 c, float sel){
  if (anySel < .5 || sel > .5) return c;
  return mix(c, vec3(dot(c, vec3(.299,.587,.114)))*.45 + .45, .7);
}

// Old lead: dull grey, a pale crust in patches, dark where it meets the glass
vec3 leadMat(vec3 n, vec2 p, float edge){
  vec3 L = normalize(vec3(LD2*.75, .65));
  float ox = smoothstep(.5, .85, fbm(p*38.));
  vec3 base = mix(leadC, oxideC, ox*.4*min(age, 1.2));
  base *= .82 + .3*fbm(p*95. + 3.);
  float dif = dot(n, L);
  float spec = pow(max(0., dot(reflect(-L, n), vec3(0,0,1))), 10.)*.2*(1. - ox*.7);
  vec3 c = base*(.42 + .7*max(dif, 0.)) + spec;
  return c*mix(.5, 1., smoothstep(0., .2, edge));
}

vec3 broadLead(Hit h, vec2 p){
  float r = length(p - h.o);
  vec2 radial = (p - h.o)/max(r, 1e-4);
  float x = h.x, e = .01, pr = smoothstep(0., .3, x)*smoothstep(1., .7, x);
  float dprof = (smoothstep(0., .3, x+e)*smoothstep(1., .7, x+e) - pr)/e;
  if (h.ring == 0.) dprof += .25*sin(x*TAU*2.);  // the wide outer came has a raised heart
  vec2 dent = (vec2(noise(p*70.), noise(p*70. + 9.)) - .5)*.35;   // small dents from being worked by hand
  vec3 n = normalize(vec3(-radial*dprof*.5 + dent, 1.));
  return leadMat(n, p, min(x, 1.-x)*2.);
}

// The centre: a coin with no rim, its symbol struck in low relief
vec3 coin(vec2 p, float g){
  float rr = length(p)/BOSS;
  vec3 mc = medal(g);   // the metal takes the hue of its medal glass, brightened to read as polished metal
  vec3 tint = mc/max(max(mc.r, mc.g), mc.b)*(g < 2.5 ? .85 : g < 3.5 ? .93 : 1.);
  vec2 rad = p/max(length(p), 1e-5);
  vec3 n;
  float groove = 0., lip = 0.;
  if (rr > .955) {
    n = normalize(vec3(rad*1.4, 1.));   // the rounded edge of the coin
  } else {
    vec2 q = p/(BOSS*.955), uv = .5 + q*.5;
    float e = .0035;
    vec2 gr = vec2(texture2D(emblem, uv + vec2(e, 0.)).a - texture2D(emblem, uv - vec2(e, 0.)).a,
                   texture2D(emblem, uv + vec2(0., e)).a - texture2D(emblem, uv - vec2(0., e)).a);
    float m = texture2D(emblem, uv).a;
    n = normalize(vec3(-gr*2.4 + p/BOSS*.18, 1.));
    n = normalize(n + vec3((noise(uv*220.) - .5)*.12*m, (noise(uv*220. + 3.) - .5)*.12*m, 0.));
    groove = clamp(dot(gr, LD2), 0., 1.)*.55;   // shadow on the far side of the relief
    lip = clamp(dot(gr, -LD2), 0., 1.)*1.2;
  }
  n = normalize(n + vec3((vec2(noise(p*160.), noise(p*160. + 4.)) - .5)*.06, 0.));   // wear and fine scratches
  vec3 rf = reflect(vec3(0., 0., -1.), n);
  vec3 L = normalize(vec3(LD2*.75, .65));
  vec3 env = mix(vec3(.13, .11, .09), mix(skyBot, skyTop, .6) + .08, smoothstep(-.4, .7, rf.y + tilt.y*.3));
  vec3 col = tint*(.18 + 1.05*dot(env, vec3(.3, .55, .15)));
  float sp = pow(max(0., dot(rf, L)), 28.)*1.3 + pow(max(0., dot(rf, L)), 6.)*.25;
  col += mix(tint, vec3(1.), .4)*sp;
  col *= 1. - groove*.62;
  col += tint*lip*.18*(1. - groove);
  if (g > 3.5) {
    float d = dot(p, normalize(vec2(1., 1.))), pos = mod(t, 7.)/7.*4. - 2. + tilt.x*.3;
    col += vec3(1., .9, .62)*exp(-pow((d - pos)*7., 2.))*.5*(1. - groove*.6);
  }
  if (rr > .985) col *= .5;
  return col;
}

// The window builds itself piece by piece (build from 0 to 1): first the lead ring inside the panes,
// then the centre, the inner and outer halves of the petals, and last the panes round the ring,
// clockwise from the top. The outer edge and the sky through the empty opening are there from the
// start, and the pieces come in over the sky.
// Each piece slides in from a little further out and fades up, landing with a faint flash.
// Every point works out which piece would be over it now and where in the built window that piece's
// glass comes from, so it is all one pass on the graphics chip.
float ease(float k){ k = clamp(k, 0., 1.); return 1. - (1.-k)*(1.-k)*(1.-k); }
${octagon ? octagonAssemble(nc) : `vec2 assemble(vec2 p, out float fade, out float flash){
  float r = length(p), a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float f = a/(TAU/${n}.);
  vec2 dir = p/max(r, 1e-4);
  fade = 0.; flash = 0.;
  float k = (build - (.38 + floor(f)/${n}.*.42))/.2, e = ease(k), rs = r - (1.-e)*.07;
  if (k > 0. && rs >= RI1 && rs <= FI) { fade = e; flash = sin(clamp(k, 0., 1.)*3.1416)*.16; return dir*rs; }
  float ci = 0., si = 0.;
  for (int i = 0; i < ${nc}; i++) { if (f >= cb[i] && f < cb[i+1]) ci = float(i); }
  for (int i = 0; i < ${ns}; i++) { if (f >= sb[i] && f < sb[i+1]) si = float(i); }
  k = (build - (.22 + si*.008))/.2; e = ease(k); rs = r - (1.-e)*.1;
  if (k > 0. && rs >= .4 && rs < RI0) { fade = e; flash = sin(clamp(k, 0., 1.)*3.1416)*.12; return dir*rs; }
  k = (build - (.12 + ci*.02))/.2; e = ease(k); rs = r - (1.-e)*.1;
  if (k > 0. && rs >= BOSS && rs < .4) { fade = e; flash = sin(clamp(k, 0., 1.)*3.1416)*.12; return dir*rs; }
  k = (build - .05)/.22; e = ease(k); rs = r/(.4 + .6*e);
  if (k > 0. && rs < BOSS) { fade = e; return dir*rs; }
  k = build/.18; e = ease(k); rs = r/(1.06 - .06*e);
  if (k > 0. && rs > RI0 && rs < RI1) { fade = e; return dir*rs; }
  if (r > FI && r <= 1.) { fade = 1.; return p; }   // the outer edge is there from the start, round the sky
  return p;
}`}

void main(){
  LD2 = normalize(vec2(-.55, .83) + tilt*.9);
  vec2 p = vUv*2. - 1., gp = p;
  float px = 2./res.x, fade = 1., flash = 0.;
  if (build < 1.) {
    gp = assemble(p, fade, flash);
    // the open sky shows through the empty opening before the glass arrives
    if (fade <= 0.) { float a = smoothstep(1., 1. - px*1.5, edgeR(p)); gl_FragColor = vec4(sky(p)*a, a); return; }
  }
  float r = edgeR(gp);
  if (r > 1.) { gl_FragColor = vec4(0.); return; }
  Hit h = geo(gp);
  vec3 col;
  if (h.coin > .5) {
    col = dim(coin(gp - h.o, h.g), h.sel);
  } else if (h.metal > .5) {
    col = broadLead(h, gp);
  } else {
    float seed = h11(h.id*1.37 + 3.), seed2 = h11(h.id*3.71 + 1.);
    // old glass is wavy: cylinder and crown glass bend what is behind them
    vec2 wob = (vec2(fbm(gp*3.5 + seed*9.), fbm(gp*3.5 + seed*9. + 4.)) - .5)*.09*wavy;
    wob += (vec2(noise(gp*14. + seed*5.), noise(gp*14. + seed*5. + 2.)) - .5)*.02*wavy;
    vec3 s = sky(p + wob);   // the sky stays put while a piece slides in over it (p is gp once built)
    float lum = dot(s, vec3(.299,.587,.114));
    float m = fbm(gp*9. + seed*13.);
    float streak = noise(vec2(dot(gp, vec2(.8,.6))*4. + seed*20., dot(gp, vec2(-.6,.8))*60.));
    if (h.g < 1.5) {
      // clear glass that has aged: not answered, or answered with no grade
      col = s*clearC*(.9 + .08*seed);
      col = mix(col, vec3(lum)*1.02, .2*min(age, 1.2));   // old glass dulls the colour of the sky
      col *= .94 + .12*(streak - .5)*mottle + .1*(m - .5)*mottle;
      vec2 bq = gp*55. + seed*3.;
      col += smoothstep(.06, .0, length(fract(bq) - .5) - .03)*step(.9, h21(floor(bq)))*.1*mottle;   // bubbles
    } else {
      vec3 g = medal(h.g)*(.88 + .24*seed);
      float dens = .7 + .7*m*mottle + .2*(streak - .5)*mottle;
      col = pow(g, vec3(dens*1.15))*(.4 + 1.05*lum + .3*sunAmt);
      if (h.g > 3.5) col += vec3(.16,.1,0.)*smoothstep(.55,.9,m);
      if (h.g > 2.5 && h.g < 3.5) col *= .92 + .12*noise(gp*120.);
      col = mix(col, s*g, .1*(1.-mottle*.5));
    }
    col += vec3(1.)*smoothstep(.74, .92, fbm(gp*16. + seed*7.))*.06*mottle;
    col *= mix(1. - .55*paint, 1., smoothstep(.0, .028 + .02*paint, h.lead));   // painted shading along the edges of each piece
    // weathering: a light haze in patches, the odd pit, dirt in some corners, a rare crack
    float haze = smoothstep(.55, .9, fbm(gp*5. + seed*3.))*.18*age*(h.g > 3.5 ? .45 : 1.);
    col = mix(col, vec3(.8,.8,.76)*(.35 + .65*lum), haze);
    vec2 pq = gp*110. + seed*9., pc = floor(pq);
    vec2 off = vec2(h21(pc + 3.1), h21(pc + 7.7))*.6 + .2;
    float pit = step(.988, h21(pc))*smoothstep(.12 + .2*h21(pc + 1.3), .04, length(fract(pq) - off));
    col = mix(col, col*.62, pit);
    float grime = (1. - smoothstep(0., .035, h.lead))*smoothstep(.55, .8, fbm(gp*9. + seed*5.));
    col *= mix(vec3(1.), vec3(.78,.7,.58), grime*.45*min(age, 1.2));
    col *= mix(vec3(1.), vec3(.95,.93,.87), .25*min(age, 1.2));
    if (seed2 > .93 && h.g < 3.5) {   // gold never cracks
      float ck = abs(noise(gp*22. + seed*40.) - .5);
      col *= mix(.25, 1., smoothstep(.0, .006, ck));
      col += vec3(.12)*smoothstep(.009, .006, ck)*step(.006, ck);
    }
    if (h.g > 2.5 && h.g < 3.5) {
      // silver: fine brushed streaks across each pane, and a cool highlight that drifts slowly round the window
      float rr = length(gp), an = atan(gp.x, gp.y);
      float brush = fbm(vec2(an*60. + seed*13., rr*4.));
      float la = .9 + .5*sin(t*.25) + tilt.x*1.4;
      float hl = pow(max(0., dot(gp/max(rr, .001), vec2(sin(la), cos(la)))), 5.);
      col = mix(col, vec3(dot(col, vec3(.299,.587,.114))), .25);
      col *= .9 + .22*brush;
      col += vec3(.86,.92,1.)*(hl*.32 + smoothstep(.62, .8, brush)*hl*.25);
    }
    if (h.g > 3.5) {
      // gold shines, a gleam runs over it every now and then, and it sparkles very faintly
      col *= 1.08;
      col += vec3(1., .86, .5)*smoothstep(.55, .95, fbm(gp*7. + seed*2.))*.1;
      float d = dot(gp, normalize(vec2(1., 1.)));
      float pos = mod(t, 7.)/7.*4. - 2. + tilt.x*.3;
      col += vec3(1., .9, .62)*(exp(-pow((d - pos)*7., 2.)) + .35*exp(-pow((d - pos + .12)*14., 2.)))*.42;
      vec2 sq = gp*90.; float sh = h21(floor(sq) + 7.);
      col += vec3(1., .96, .85)*step(.985, sh)*pow(max(0., sin(t*1.7 + sh*60.)), 24.)*smoothstep(.35, .0, length(fract(sq) - .5))*.35;
    }
    if (geo(gp + LD2*.008).metal > .5) col *= .82;   // the broad lead stands proud and shades the glass a little
    float sheen = smoothstep(.0, 1., 1. - abs(dot(gp - tilt*.45, normalize(vec2(1., -1.))) + .25)*1.4);
    col += vec3(1., .95, .88)*sheen*.04;
    col = dim(col, h.sel);
    // the thin lead between pieces, and solder where leads meet
    float bw = lw*1.85;
    if (h.blob < bw + px) {
      float x = clamp(h.blob/bw, 0., 1.);
      vec3 sc = leadMat(vec3(0., 0., 1.), gp + 5., 1.)*1.18*(.65 + .55*(1. - x*x)) + .12*pow(1. - x, 8.);
      col = mix(sc, col, smoothstep(bw - px*.6, bw + px*.6, h.blob));
    } else if (h.lead < lw + px) {
      float x = clamp(h.lead/lw, 0., 1.);
      col = mix(leadMat(vec3(0., 0., 1.), gp, 1. - x)*(.7 + .45*(1. - x*x)), col, smoothstep(lw - px*.6, lw + px*.6, h.lead));
    }
  }
  col *= mix(.6, 1., smoothstep(1., .985, r));
  col += flash;
  float alpha = smoothstep(1., 1. - px*1.5, r)*fade;
  if (build < 1.) {   // a piece still fading in lies over the open sky
    float skyA = smoothstep(1., 1. - px*1.5, edgeR(p))*(1. - alpha);
    gl_FragColor = vec4(col*alpha + sky(p)*skyA, alpha + skyA);
    return;
  }
  gl_FragColor = vec4(col*alpha, alpha);
}`;

// Coin artwork, black raised on transparent (sources and licences in design/window/art/README.md).
const ART: Partial<Record<Mark, string>> = { bronze: '/window/coin-bronze.svg', silver: '/window/coin-silver.png', gold: '/window/coin-gold.svg' };
const artImages: Partial<Record<Mark, Promise<HTMLImageElement | null>>> = {};
function loadArt(m: Mark) {
  const src = ART[m];
  if (!src) return Promise.resolve(null);
  return (artImages[m] ??= new Promise((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  }));
}
// Dark parts of the drawing become the raised metal. 1024 square so the coin stays sharp when large.
// Kept once made, as each switch between the catechisms makes a new window.
const emblems = new Map<HTMLImageElement | null, HTMLCanvasElement>();
function emblemCanvas(im: HTMLImageElement | null) {
  const made = emblems.get(im);
  if (made) return made;
  const N = im ? 1024 : 1; // no coin: one clear pixel
  const c = document.createElement('canvas');
  c.width = c.height = N;
  emblems.set(im, c);
  if (!im) return c;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const w = im.naturalWidth || N, h = im.naturalHeight || N, s = (N * 0.66) / Math.max(w, h);
  x.drawImage(im, (N - w * s) / 2, (N - h * s) / 2, w * s, h * s);
  const d = x.getImageData(0, 0, N, N), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    a[i + 3] *= 1 - (a[i] + a[i + 1] + a[i + 2]) / 765;
    a[i] = a[i + 1] = a[i + 2] = 0;
  }
  x.putImageData(d, 0, 0);
  return c;
}

const CODE: Record<Mark, number> = { new: 0, none: 1, bronze: 2, silver: 3, gold: 4 };
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export interface Glass {
  /** What to draw: the progress, and any questions picked. */
  set(progress: ProgressState, selected?: ReadonlySet<number>): void;
  /** Draws one frame. t in seconds; tilt each way from -1 to 1; build from 0 (nothing) to 1 (the whole window). */
  draw(t: number, tilt?: [number, number], build?: number): void;
}

/** Starts compiling the current catechism's window. It doesn't wait: asking how it went is what waits. */
function compile(gl: WebGLRenderingContext): WebGLProgram {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fragmentShader()]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(pr, s);
  }
  gl.linkProgram(pr);
  return pr;
}

type Pane = { canvas: HTMLCanvasElement; glass: Glass };
const panes: Partial<Record<CatechismId, Pane>> = {};

/**
 * The current catechism's window on a canvas of its own, to put on the page; null where WebGL isn't available. It is
 * kept and handed out again, as making one takes long enough to hold up the switch between the catechisms.
 */
export function windowPane(): Pane | null {
  const kept = panes[catechism];
  if (kept && !kept.canvas.isConnected && !kept.canvas.getContext('webgl')?.isContextLost()) return kept;
  const canvas = document.createElement('canvas');
  const glass = createGlass(canvas);
  if (!glass) return null;
  const pane = { canvas, glass };
  if (!kept?.canvas.isConnected) panes[catechism] = pane; // else the kept one is in use elsewhere on the page
  return pane;
}

/** Makes the other catechism's window ahead, so the first switch to it starts at once. Returns a way to stop. */
export function warmOtherWindow(): () => void {
  const other = catechism === 'larger' ? 'shorter' : 'larger';
  const gl = panes[other] ? null : document.createElement('canvas').getContext('webgl');
  if (!gl) return () => {};
  // Compiled in the background first, which the browser remembers: making the window straight away would freeze the page while it compiles.
  inCatechism(other, () => compile(gl));
  const timer = setTimeout(() => {
    if (!panes[other]) inCatechism(other, windowPane)?.glass.draw(0);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }, 1500);
  return () => clearTimeout(timer);
}

/** A WebGL window on this canvas, or null where WebGL isn't available. */
export function createGlass(canvas: HTMLCanvasElement, opts: { keep?: boolean } = {}): Glass | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!opts.keep });
  if (!gl) return null;
  const pr = compile(gl);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    gl.getAttachedShaders(pr)?.forEach((s) => gl.getShaderInfoLog(s) && console.error(gl.getShaderInfoLog(s)));
    return null;
  }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(pr, n);
  const tex = (unit: number, filter: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const tProg = tex(0, gl.NEAREST), tEm = tex(1, gl.LINEAR);
  gl.uniform1i(U('prog'), 0);
  gl.uniform1i(U('emblem'), 1);
  const TOTAL = total(), CATEGORIES = categories(), SECTIONS = sections(), { cat0, centre: centreSlot, sec0 } = slots();
  gl.uniform1fv(U('cb'), [0, ...CATEGORIES.map((c) => c.to)]);
  gl.uniform1fv(U('sb'), [0, ...SECTIONS.map((c) => c.to)]);
  gl.uniform3fv(U('mB'), MEDALS.bronze);
  gl.uniform3fv(U('mS'), MEDALS.silver);
  gl.uniform3fv(U('mG'), MEDALS.gold);
  let coinShown: Mark | null | undefined;

  return {
    set(progress, selected) {
      const b = new Uint8Array(256 * 4);
      const put = (i: number, m: Mark | null, picked: boolean) => {
        b[i * 4] = CODE[m ?? 'new'] * 60;
        b[i * 4 + 1] = picked ? 255 : 0;
      };
      for (let id = 1; id <= TOTAL; id++) put(id - 1, questionMark(progress, id), !!selected?.has(id));
      CATEGORIES.forEach((c, i) => put(cat0 + i, lowestMedal(progress, range(c.from, c.to)), covers(selected, c)));
      const centre = lowestMedal(progress, range(1, TOTAL));
      put(centreSlot, centre, covers(selected, { from: 1, to: TOTAL }));
      SECTIONS.forEach((s, i) => put(sec0 + i, lowestMedal(progress, range(s.from, s.to)), covers(selected, s)));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tProg);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.uniform1f(U('anySel'), selected?.size ? 1 : 0);
      if (centre !== coinShown) {
        coinShown = centre;
        void loadArt(centre ?? 'new').then((im) => {
          if (coinShown !== centre || gl.isContextLost()) return;
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, tEm);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, emblemCanvas(im));
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.generateMipmap(gl.TEXTURE_2D);
        });
      }
    },
    draw(t, tilt = [0, 0], build = 1) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U('res'), canvas.width, canvas.height);
      gl.uniform1f(U('t'), t);
      gl.uniform2f(U('tilt'), tilt[0], tilt[1]);
      gl.uniform1f(U('build'), build);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/** The window drawn once at this many pixels square, for the share image. */
export async function windowImage(progress: ProgressState, size: number): Promise<HTMLCanvasElement | null> {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const glass = createGlass(c, { keep: true });
  if (!glass) return null;
  const centre = lowestMedal(progress, range(1, total()));
  await loadArt(centre ?? 'new');
  glass.set(progress);
  await new Promise(requestAnimationFrame); // the coin's artwork is uploaded once its image has loaded
  glass.draw(0);
  const out = document.createElement('canvas'); // a plain copy, so the WebGL context can be let go at once
  out.width = out.height = size;
  out.getContext('2d')!.drawImage(c, 0, 0);
  c.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
}

/* ---------------- tilt: the phone's orientation, shared by every window ---------------- */

const tilt = { x: 0, y: 0, base: null as null | { b: number; g: number }, on: false };
function onOrient(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return;
  // Measured from how the phone is held; the rest point drifts slowly to follow it.
  if (!tilt.base) tilt.base = { b: e.beta, g: e.gamma };
  tilt.base.b += (e.beta - tilt.base.b) * 0.01;
  tilt.base.g += (e.gamma - tilt.base.g) * 0.01;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  tilt.x = clamp((e.gamma - tilt.base.g) / 12);
  tilt.y = clamp((e.beta - tilt.base.b) / 12);
}
type OrientationWithPermission = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
/** Starts listening where no permission is needed (Android). */
export function listenForTilt() {
  if (tilt.on || typeof DeviceOrientationEvent === 'undefined') return;
  if ((DeviceOrientationEvent as OrientationWithPermission).requestPermission) return; // iPhone: needs a tap first
  tilt.on = true;
  window.addEventListener('deviceorientation', onOrient);
}
/** On iPhone, asks to read the phone's orientation. Must be called from a tap. */
export function askForTilt() {
  const D = typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as OrientationWithPermission);
  if (tilt.on || !D?.requestPermission) return;
  tilt.on = true;
  D.requestPermission()
    .then((r) => r === 'granted' && window.addEventListener('deviceorientation', onOrient))
    .catch(() => {});
}
/** A finger dragging on the screen tilts the window instead, while it is down. */
const drag = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
export function startDrag(x: number, y: number) {
  Object.assign(drag, { on: true, x, y, dx: 0, dy: 0 });
}
/** Returns whether the finger has moved far enough to count as a drag rather than a tap. */
export function moveDrag(x: number, y: number) {
  drag.dx = x - drag.x;
  drag.dy = y - drag.y;
  return Math.hypot(drag.dx, drag.dy) > 8;
}
export function endDrag() {
  drag.on = false;
}
/** Each way from -1 to 1: the drag while there is one, else the phone. */
export function currentTilt(): [number, number] {
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return drag.on ? [clamp(drag.dx / 100), clamp(drag.dy / 100)] : [tilt.x, tilt.y];
}
