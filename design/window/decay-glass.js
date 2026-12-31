// The app's window drawing (lib/windowGlass.ts) with six kinds of wear added, for deteriorating.html.
const ALL_SET_ID = "all";
const QUESTION_SETS = [
  { id: ALL_SET_ID, label: 'Westminster Shorter Catechism', level: 0, from: 1, to: 107 },

  // --- divisions ----------------------------------------------------
  {
    id: 'd1',
    label: 'Division 1: What we are to believe',
    level: 1,
    from: 1,
    to: 38,
    blurb: 'God, creation and providence, the fall, and salvation in Christ.',
  },
  {
    id: 'd2',
    label: 'Division 2: What we are to do',
    level: 1,
    from: 39,
    to: 107,
    blurb: 'The moral law and the Ten Commandments, the way to be saved, and the means of grace.',
  },

  // --- categories ---------------------------------------------------
  { id: 'c1', label: 'God', level: 2, from: 1, to: 12 },
  { id: 'c2', label: 'The Fall', level: 2, from: 13, to: 19 },
  { id: 'c3', label: 'Salvation', level: 2, from: 20, to: 31 },
  { id: 'c4', label: 'Benefits of Salvation', level: 2, from: 32, to: 38 },
  { id: 'c5', label: 'Moral Law', level: 2, from: 39, to: 44 },
  { id: 'c6', label: 'Ten Commandments', level: 2, from: 45, to: 81 },
  { id: 'c7', label: 'Keeping the law', level: 2, from: 82, to: 88 },
  { id: 'c8', label: 'Word and Sacraments', level: 2, from: 89, to: 97 },
  { id: 'c9', label: 'Prayer', level: 2, from: 98, to: 107 },

  // --- sections (booklet contents page) -------------------------------
  { id: 's1', label: 'Introductory', level: 3, from: 1, to: 3 },
  { id: 's2', label: 'What God is', level: 3, from: 4, to: 6 },
  { id: 's3', label: 'What God has done', level: 3, from: 7, to: 8 },
  { id: 's4', label: 'Creation', level: 3, from: 9, to: 10 },
  { id: 's5', label: 'Providence', level: 3, from: 11, to: 12 },
  { id: 's6', label: 'How man sinned', level: 3, from: 13, to: 15 },
  { id: 's7', label: "Consequences of man's sin", level: 3, from: 16, to: 19 },
  { id: 's8', label: 'Salvation', level: 3, from: 20, to: 22 },
  { id: 's9', label: "Christ's work in salvation", level: 3, from: 23, to: 28 },
  { id: 's10', label: "The Spirit's work in salvation", level: 3, from: 29, to: 31 },
  { id: 's11', label: 'The benefits of salvation in this life', level: 3, from: 32, to: 36 },
  { id: 's12', label: 'The benefits of salvation after this life', level: 3, from: 37, to: 38 },
  { id: 's13', label: 'The moral law', level: 3, from: 39, to: 44 },
  { id: 's14', label: 'The First Commandment', level: 3, from: 45, to: 48 },
  { id: 's15', label: 'The Second Commandment', level: 3, from: 49, to: 52 },
  { id: 's16', label: 'The Third Commandment', level: 3, from: 53, to: 56 },
  { id: 's17', label: 'The Fourth Commandment', level: 3, from: 57, to: 62 },
  { id: 's18', label: 'The Fifth Commandment', level: 3, from: 63, to: 66 },
  { id: 's19', label: 'The Sixth Commandment', level: 3, from: 67, to: 69 },
  { id: 's20', label: 'The Seventh Commandment', level: 3, from: 70, to: 72 },
  { id: 's21', label: 'The Eighth Commandment', level: 3, from: 73, to: 75 },
  { id: 's22', label: 'The Ninth Commandment', level: 3, from: 76, to: 78 },
  { id: 's23', label: 'The Tenth Commandment', level: 3, from: 79, to: 81 },
  { id: 's24', label: 'Penalty of the law', level: 3, from: 82, to: 84 },
  { id: 's25', label: 'The way to be saved', level: 3, from: 85, to: 88 },
  { id: 's26', label: 'The Bible as a means of grace', level: 3, from: 89, to: 90 },
  { id: 's27', label: 'The sacraments as a means of grace', level: 3, from: 91, to: 93 },
  { id: 's28', label: 'Baptism', level: 3, from: 94, to: 95 },
  { id: 's29', label: "The Lord's Supper", level: 3, from: 96, to: 97 },
  { id: 's30', label: 'Prayer as a means of grace', level: 3, from: 98, to: 99 },
  { id: 's31', label: "The Lord's Prayer", level: 3, from: 100, to: 107 },
];
const RANK = { new: -1, none: 0, bronze: 1, silver: 2, gold: 3 };
const questionMark = (p, id) => p.marks[id];
const lowestMedal = (p, ids) => { let low = null; for (const id of ids) { const m = p.marks[id]; if (RANK[m] < 1) return null; if (!low || RANK[m] < RANK[low]) low = m; } return low; };
const worst = (p, ids) => lowestMedal(p, ids) ? Math.max(...ids.map((id) => p.wear[id])) : 0;
/**
 * Draws the stained-glass window live with WebGL (design/window/looks.html, style C · Pale,
 * and design/window/coins.html). The outer ring has a pane per question, clockwise from the
 * top; the petals are the nine categories; the centre is clear glass until every question has
 * a medal, then a coin of the lowest medal with its Reformation symbol struck in relief.
 *
 * ponytail: the sky is always a light-cloud day and there is no rain; time of day and weather
 * come with their own design step (design/window/design-plan.md, steps 4 and 5).
 */



const TOTAL = 107;
const CATEGORIES = QUESTION_SETS.filter((s) => s.level === 2);
const SECTIONS = QUESTION_SETS.filter((s) => s.level === 3);

/** Every question from `from` to `to` is picked: its petal piece (or the centre, for all 107) lights up and is outlined. */
function covers(selected                                 , { from, to }                              )          {
  if (!selected?.size) return false;
  for (let id = from; id <= to; id++) if (!selected.has(id)) return false;
  return true;
}

/** Radii as a fraction of the window's radius: the centre, the ring between petals and panes, and the outer lead band. */
const RADII = { centre: 0.175, petalsMid: 0.4, petalsOut: 0.585, panesIn: 0.612, panesOut: 0.94 };

// hue 0-360, saturation and lightness 0-100, to red, green, blue 0-1
function hsl(h        , s        , l        ) {
  s /= 100;
  l /= 100;
  const k = (n        ) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
}
/** The approved medal glass colours. The coins take their metal from these too. */
const MEDALS = { bronze: hsl(18, 33, 44), silver: hsl(199, 13, 64), gold: hsl(46, 37, 47) };

const VS = 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }';
const FS = `
precision highp float;
varying vec2 vUv;
uniform vec2 res, tilt; uniform float t, anySel, build, style, trace, zs; uniform vec2 zoff;
uniform sampler2D prog, emblem;
uniform float cb[${CATEGORIES.length + 1}], sb[${SECTIONS.length + 1}];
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
struct Hit { float metal; float lead; float blob; float id; float g; float x; float ring; float sel; float d; };
Hit geo(vec2 p){
  Hit h; h.metal = 0.; h.lead = 1.; h.blob = 1.; h.id = -1.; h.g = 0.; h.x = 0.; h.ring = 0.; h.sel = 0.; h.d = 0.;
  float r = length(p), a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float s = TAU/107., f = a/s;
  if (r > FI) { h.metal = 1.; h.x = (r-FI)/(1.-FI); return h; }
  if (r > RI0 && r < RI1) { h.metal = 1.; h.ring = 1.; h.x = (r-RI0)/(RI1-RI0); return h; }
  if (r >= RI1) {
    float idx = floor(f); h.id = idx; h.g = grade(idx); h.d = cell(idx).b; h.sel = cell(idx).g;
    float fr = fract(f), dA = min(fr, 1.-fr)*s*r;
    h.lead = min(dA, min(r-RI1, FI-r)*1.6);
    h.blob = min(length(vec2(dA, FI-r)), length(vec2(dA, r-RI1)));
    return h;
  }
  if (r >= BOSS) {
    float ci = 0., lo = 0., hi = 107.;
    for (int i = 0; i < ${CATEGORIES.length}; i++) { if (f >= cb[i] && f < cb[i+1]) { ci = float(i); lo = cb[i]; hi = cb[i+1]; } }
    float dB = min(f-lo, hi-f)*s*r;
    h.id = 110. + ci; h.g = grade(110. + ci); h.d = cell(110. + ci).b; h.sel = cell(110. + ci).g;
    // the outer half of each petal is cut into the category's sections; the inner half is whole
    float mid = ${RADII.petalsMid}, dArc = abs(r - mid), dc = 1., si = 0.;
    if (r > mid) {
      float slo = 0., shi = 107.;
      for (int i = 0; i < ${SECTIONS.length}; i++) { if (f >= sb[i] && f < sb[i+1]) { si = float(i); slo = sb[i]; shi = sb[i+1]; } }
      dc = min(f-slo, shi-f)*s*r;
      h.g = grade(128. + si); h.d = cell(128. + si).b;                  // a section shows its own lowest medal
      h.sel = max(h.sel, cell(128. + si).g);   // a section picked on its own
    }
    h.lead = min(min(min(dArc, dc), dB), min(r-BOSS, RI0-r)*1.6);
    h.blob = min(length(vec2(dc, dArc)), length(vec2(dc, RI0-r)));
    h.blob = min(h.blob, length(vec2(dB, dArc)));
    h.id += si*.013 + (r > mid ? .5 : 0.);
    return h;
  }
  // the centre is clear glass until every question has a medal, then a coin
  h.id = 120.; h.g = grade(120.); h.d = cell(120.).b; h.sel = cell(120.).g; if (h.g < 1.5) h.g = 0.;
  h.lead = (BOSS - r)*1.6;
  return h;
}

vec3 tarnish(float g){ return g < 2.5 ? vec3(.34,.56,.47) : g < 3.5 ? vec3(.22,.20,.25) : vec3(.38,.26,.14); }
// distance to the nearest crack, and two random numbers for the shard
vec3 shards(vec2 x){
  vec2 n = floor(x), f = fract(x), mr = vec2(0.), id = vec2(0.); float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = vec2(float(i), float(j)), r = c + vec2(h21(n+c+1.7), h21(n+c+9.2)) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; id = n + c; } }
  float e = 8.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 c = vec2(float(i), float(j)), r = c + vec2(h21(n+c+1.7), h21(n+c+9.2)) - f;
    if (dot(mr-r, mr-r) > 1e-5) e = min(e, dot(.5*(mr+r), normalize(r-mr))); }
  return vec3(e, h21(id + 3.3), h21(id + 8.1));
}
// The glass (col) after wear w, from 0 fresh to 1 gone. cl is clear glass there and raw the open sky.
vec3 worn(vec3 col, vec3 cl, vec3 raw, vec2 q, float w, float g, float lead, float seed){
  if (w <= 0.) return col;
  bool gone = g < 1.5;
  if (gone && trace < .5) return cl;
  if (gone) { col = cl; w = .8; }
  float lum = dot(cl, vec3(.299,.587,.114)), edge = 1. - smoothstep(0., .03, lead);
  if (style < .5) {                                   // fade
    if (gone) return cl*vec3(.86,.85,.82);
    return mix(col, cl, w*.93);
  } else if (style < 1.5) {                           // dust and soot
    float f = fbm(q*8. + seed*5.)*.85 + edge*.3, th = mix(.95, .12, w);
    vec3 dust = vec3(.43,.39,.32)*(.45 + .6*lum)*(.8 + .4*noise(q*140.));
    return mix(col, dust, smoothstep(th - .16, th + .16, f)*.9);
  } else if (style < 2.5) {                           // tarnish
    float f = fbm(q*12. + seed*9.) + edge*.15, th = mix(.9, .15, min(1., w*1.1));
    vec3 tc = (gone ? vec3(.5,.5,.48) : tarnish(g))*(.45 + .75*lum)*(.8 + .4*noise(q*70.));
    col = mix(col, tc, smoothstep(th - .12, th + .12, f)*(gone ? .45 : .92));
    return gone ? col : mix(col, cl, smoothstep(.9, 1., w)*.6);
  } else if (style < 3.5) {                           // moss
    float f = fbm(q*13. + seed)*.75 + edge*.38, th = mix(1.02, .2, w);
    float cov = smoothstep(th - .03, th + .03, f), sh = smoothstep(th - .1, th, f);
    vec3 mo = mix(vec3(.15,.23,.08), vec3(.46,.55,.22), noise(q*75.))*(.6 + .55*noise(q*190.));
    return mix(col*(1. - .35*sh), mo, cov);
  } else if (style < 4.5) {                           // the colour flakes off
    float f = fbm(q*15. + seed*7.), th = mix(.27, .66, w);
    if (gone) return mix(cl*.72, cl, smoothstep(.70, .67, f));
    float flake = smoothstep(th + .012, th - .012, f), rim = smoothstep(.05, .0, abs(f - th - .02));
    return mix(col*(1. - .4*rim), cl, flake);
  }
  vec3 v = shards(q*21. + seed*31.);                  // cracks, then pieces fall out
  float line = 1. - smoothstep(.0, .055, v.x), a = smoothstep(.02, .6, w);
  float fell = step(v.z, gone ? .72 : smoothstep(.45, 1., w)*.85);
  col = mix(col, col*.18, line*step(v.y, a));
  return mix(col, raw*mix(.45, 1.08, smoothstep(.0, .12, v.x)), fell);
}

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
  float r = length(p);
  vec2 radial = p/max(r, 1e-4);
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
vec2 assemble(vec2 p, out float fade, out float flash){
  float r = length(p), a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float f = a/(TAU/107.);
  vec2 dir = p/max(r, 1e-4);
  fade = 0.; flash = 0.;
  float k = (build - (.38 + floor(f)/107.*.42))/.2, e = ease(k), rs = r - (1.-e)*.07;
  if (k > 0. && rs >= RI1 && rs <= FI) { fade = e; flash = sin(clamp(k, 0., 1.)*3.1416)*.16; return dir*rs; }
  float ci = 0., si = 0.;
  for (int i = 0; i < ${CATEGORIES.length}; i++) { if (f >= cb[i] && f < cb[i+1]) ci = float(i); }
  for (int i = 0; i < ${SECTIONS.length}; i++) { if (f >= sb[i] && f < sb[i+1]) si = float(i); }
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
}

void main(){
  LD2 = normalize(vec2(-.55, .83) + tilt*.9);
  vec2 p = (vUv*2. - 1.)*zs + zoff, gp = p;
  float px = 2.*zs/res.x, fade = 1., flash = 0.;
  if (build < 1.) {
    gp = assemble(p, fade, flash);
    // the open sky shows through the empty opening before the glass arrives
    if (fade <= 0.) { float a = smoothstep(1., 1. - px*1.5, length(p)); gl_FragColor = vec4(sky(p)*a, a); return; }
  }
  float r = length(gp);
  if (r > 1.) { gl_FragColor = vec4(0.); return; }
  Hit h = geo(gp);
  vec3 col;
  if (r < BOSS && h.g > 1.5) {
    col = coin(gp, h.g);
    col = mix(col, dot(col, vec3(.299,.587,.114))*tarnish(h.g)*1.7, h.d*.85*smoothstep(.75 - h.d*.75, 1. - h.d*.6, fbm(gp*14.) + .15));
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
    {
      vec3 cl = s*clearC*(.9 + .08*seed);
      cl = mix(cl, vec3(lum)*1.02, .2);
      cl *= .94 + .12*(streak - .5)*mottle + .1*(m - .5)*mottle;
      cl *= mix(1. - .55*paint, 1., smoothstep(.0, .028 + .02*paint, h.lead));
      col = worn(col, cl, sky(p), gp, h.d, h.g, h.lead, seed);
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
    float skyA = smoothstep(1., 1. - px*1.5, length(p))*(1. - alpha);
    gl_FragColor = vec4(col*alpha + sky(p)*skyA, alpha + skyA);
    return;
  }
  gl_FragColor = vec4(col*alpha, alpha);
}`;

// Coin artwork, black raised on transparent (sources and licences in design/window/art/README.md).
const ART                                = { bronze: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI1NjAiIGhlaWdodD0iNTYwIiB2aWV3Qm94PSI5MCA0OTcgMjcyIDI3MiI+PGcgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjUiPjxwYXRoIGQ9Im0xMDkgNjI0LjggNjMgOTUuN2MyMC40LTI4LjUgNjcuMi00Ni44IDkzLjctNDAuNyAzMi42LTIyLjQgNjkuMi0xOC4zIDc5LjQtMTAuMkwyNzEuOCA1NzRzLTUxLTE0LjItNzEuMyAxNi4zQzE2NCA1NzQgMTE5LjEgNjAwLjQgMTA5IDYyNC44eiIvPjxwYXRoIGZpbGw9IiNmZmYiIGQ9Im0xMTYuNyA2MTIuMiA1NSA4My41YzIyLjQtNDAuNyA2Ny4yLTU5IDg5LjYtMzIuNiAzNC42LTQ4LjkgNzUuMyAwIDc5LjQgMGwtNzMuMy05OS43cy00OC45LTIyLjQtNjkuMiA4Yy0yMC40LTE2LjItNjkuMyA0LjItODEuNSA0MC44eiIvPjxwYXRoIGZpbGw9Im5vbmUiIGQ9Im0xOTkuNSA1NzEuOSA2My4xIDg1LjVjOC4yIDEyLjItOC4xIDM0LjYgMjYuNSA0OC45Ii8+PC9nPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2Utd2lkdGg9IjMuMiIgZD0ibTEzNy42IDYxMS40IDMuMS0zLjcgMy4zLTMuNSAzLjUtMy4zIDMuNi0zIDMuOC0yLjcgMy45LTIuNiA0LTIuMiA0LTIgNC4xLTEuNiA0LTEuNCA0LjEtMS4xIDQtLjggNC0uNSAzLjgtLjEgMy43LjIgMy42LjZtLTU1LjMgMzUgMy4yLTMuOCAzLjMtMy41IDMuNi0zLjIgMy42LTMuMSAzLjgtMi43IDQtMi41IDQtMi4yIDQtMiA0LjEtMS42IDQuMS0xLjQgNC0xIDQtLjggNC0uNGgzLjhsMy44LjMgMy42LjYiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMwMDAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLXdpZHRoPSIzLjIiIGQ9Im0xNDguMSA2MjUuOSAzLjItMy43IDMuNC0zLjUgMy41LTMuMyAzLjgtMyAzLjgtMi44IDMuOS0yLjUgNC0yLjIgNC4xLTEuOSA0LjEtMS42IDQuMS0xLjMgNC0xIDQuMS0uNyAzLjktLjNoMy45bDMuNy4zIDMuNi43Ii8+PHBhdGggZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS13aWR0aD0iMy4yIiBkPSJtMTUzLjMgNjMzLjIgMS42LTEuOSAxLjctMS45IDEuNy0xLjggMS43LTEuNyAxLjgtMS43IDEuOC0xLjYgMS45LTEuNSAxLjktMS41IDEuOS0xLjQgMS45LTEuNCAyLTEuMiAyLTEuMiAyLTEuMiAyLTEgMi4xLTEgMi0uOW0tMjQuOCAzMC4xIDMuMy0zLjcgMy41LTMuNiAzLjctMy4zIDMuOC0zIDMuOS0yLjcgNC0yLjUgNC0yLjIgNC4xLTEuOCA0LjEtMS42IDQuMS0xLjIgNC4xLS45IDQtLjYgNC0uMiAzLjguMSAzLjguNSAzLjYuOSIvPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2Utd2lkdGg9IjMuMiIgZD0ibTE2My44IDY0Ny43IDMuMy0zLjggMy42LTMuNiAzLjctMy4zIDMuOC0zIDMuOS0yLjcgNC0yLjUgNC4xLTIuMSA0LjEtMS45IDQuMS0xLjUgNC4xLTEuMiA0LjEtLjkgNC0uNSA0LS4xIDMuOS4yIDMuNy41IDMuNiAxIi8+PHBhdGggZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS13aWR0aD0iMy4yIiBkPSJtMTY5IDY1NSAzLjQtMy45IDMuNi0zLjUgMy44LTMuMyAzLjgtMy4xIDQtMi43IDQtMi40IDQuMS0yLjIgNC4xLTEuOCA0LjEtMS41IDQuMS0xLjEgNC4xLS45IDQuMS0uNCAzLjktLjEgMy45LjIgMy43LjcgMy42IDEiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMwMDAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLXdpZHRoPSIzLjIiIGQ9Im0xNzQuMiA2NjIuMiAzLjUtMy44IDMuNy0zLjYgMy43LTMuMyAzLjktMyA0LTIuOCA0LjEtMi40IDQuMS0yLjEgNC4xLTEuOCA0LjEtMS41IDQuMi0xLjEgNC0uOCA0LjEtLjRoMy45bDMuOS4zIDMuOC43IDMuNiAxLjFtNDEtNTYuNC0xLjktLjktMi4zLTEtMi42LTEtMi45LTEuMS0zLjEtMS0zLjItMS0zLjUtLjgtMy42LS44LTMuNy0uNS0zLjgtLjQtMy45LS4xLTMuOS4yLTMuOC41LTMuOS45LTMuOCAxLjMtMy43IDEuN202MCAxMi43LTItMS0yLjMtMS4xLTIuNS0xLjEtMi45LTEuMi0zLjEtMS4xLTMuMy0xLjEtMy40LTEtMy42LS44LTMuNy0uNy0zLjktLjQtMy44LS4xLTQgLjEtMy45LjUtMy45LjgtMy44IDEuMy0zLjggMS44bTYwLjMgMTMuOC0yLTEuMS0yLjMtMS4yLTIuNi0xLjItMi44LTEuMy0zLjEtMS4yLTMuMy0xLjItMy40LTEuMS0zLjYtLjktMy44LS44LTMuOC0uNS0zLjktLjItMy45LjEtNCAuNC00IC45LTMuOSAxLjMtMy44IDEuOCIvPjxwYXRoIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2Utd2lkdGg9IjMuMiIgZD0ibTI3My45IDU5Ny4zLTEuOC0uNC0xLjktLjQtMS45LS4zLTEuOS0uMy0yLS4yLTItLjFoLTJsLTEuOS4xLTIgLjEtMiAuMy0yIC4zLTIgLjUtMiAuNi0yIC44LTIgLjgtMS45IDFtNjAuOSAxNS45LTItMS4yLTIuMy0xLjQtMi42LTEuNC0yLjktMS41LTMtMS41LTMuMy0xLjQtMy41LTEuMy0zLjYtMS4xLTMuNy0uOS0zLjktLjctMy45LS40aC00bC00LjEuNC00IC45LTQgMS4zLTQgMS45Ii8+PHBhdGggZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMDAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS13aWR0aD0iMy4yIiBkPSJtMzA5LjkgNjI0LjctMi0xLjQtMi40LTEuNC0yLjUtMS42LTIuOS0xLjUtMy0xLjYtMy4zLTEuNS0zLjUtMS40LTMuNi0xLjItMy44LTEtMy44LS44LTQtLjQtNC0uMS00LjEuNC00LjEuOC00LjEgMS40LTQuMSAxLjkiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMwMDAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLXdpZHRoPSIzLjIiIGQ9Im0zMTYuMyA2MzMuMy0yLjEtMS40LTIuMy0xLjUtMi42LTEuNy0yLjgtMS43LTMuMS0xLjYtMy4yLTEuNi0zLjUtMS41LTMuNi0xLjQtMy44LTEuMS0zLjktLjgtNC0uNS00LS4xLTQuMS4zLTQuMi45LTQuMSAxLjMtNC4yIDIiLz48cGF0aCBmaWxsPSJub25lIiBzdHJva2U9IiMwMDAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLXdpZHRoPSIzLjIiIGQ9Im0zMjIuNiA2NDItMi0xLjUtMi4zLTEuNi0yLjYtMS44LTIuOC0xLjgtMy4xLTEuOC0zLjMtMS43LTMuNC0xLjYtMy42LTEuNC0zLjgtMS4yLTMuOS0uOS00LS42LTQuMS0uMS00LjIuMy00LjIuOC00LjIgMS40LTQuMiAyIi8+PC9zdmc+', silver: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAABWoAAAVqCAYAAAB3TkdyAABh6ElEQVR4nOzdi7LbNpMwWjPl939lnvLMv+c4O9KWKOLSl7WqUvNNYksU0GiALQj89QsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADg/2sPjgkAAAAQBtk/9Vp4AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOwsf0AjBC3tK8kAAAAASUVORK5CYII=', gold: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0ODUuMyIgaGVpZ2h0PSI0NzMuMyI+PHBhdGggZD0iTTMwMi44IDQ2OGMtMy43LTMtNi44LTUuOS02LjgtNi41IDAtMi02LjgtNC4yLTEzLjItNC4yLTQuNyAwLTcgLjctOC44IDIuNy0zLjEgMy41LTMuOSAzLjQtMTAuNi0xLjEtMTAuNC03LTE2LjUtOC42LTMxLjMtOC0xNC4yLjYtMTkuMyAyLjUtMTQuMiA1LjYgNi4yIDMuNyA5LjQgNy4zIDggOC44LTEgMS00LjMuNS0xMi0yYTQ5IDQ5IDAgMCAwLTE3LjktMy4xYy00IC4yLTkuNC0uNC0xMi0xLjItOS42LTMuMi0xOC4yLTIuNi0yNC4yIDEuNGEyOSAyOSAwIDAgMS0xMy4yIDQgODIgODIgMCAwIDAtMTYgMy42Yy04LjggMy4xLTIyIDMuNS0yNy40LjctMi4xLTEuMS02LjctMi0xMC4yLTItNS4zIDAtNi4zLS40LTYuMy0yLjYgMC0zLjQgOS4xLTQuMyAxNS44LTEuNWE1MyA1MyAwIDAgMCAzMi44LTEuNGM5LjItMy43IDExLTcgNC43LTguM2ExMiAxMiAwIDAgMC02LjcuNGMtNC43IDIuNi02LjYgMS43LTYuNi0zLjIgMC0zLjMtMS01LjItMy02LjctMy41LTIuNC0xMi44LTIuNy0xNy43LS41LTIuOSAxLjMtNC4yIDEuMi03LjMtLjctNS45LTMuNC0xMi0yLjgtMTYuNiAxLjctNy42IDcuMy0yNyAxMi42LTI1LjkgNy4yLjQtMS43IDIuOC0yLjggOC4yLTMuOXExMi42LTIuNSA5LjUtNS44Yy0zLjQtMy4zLTM2LjctNy00Ni42LTUuMmwtNy44IDEuNGMtNC44LjgtMy44LTMgMS40LTUuMSA0LjMtMS45IDguNy0yIDI4LjMtMS40IDIwLjUuNyAyNC40LjUgMzIuOC0xLjkgOC42LTIuMyAxMS41LTIuNSAyOC4xLTEuNCAxMC4yLjcgMTkuMi45IDE5LjkuNHM4LTEuMiAxNi0xLjZhODUgODUgMCAwIDAgMjcuMi01LjJjMTEuNC00IDEzLjUtNC4zIDIyLjItMy40IDEyLjMgMS4xIDE1LjMtLjIgMTUuMy03IDAtMTEtOC45LTE4LjQtMjAuNC0xNy4zLTUuNi41LTcuNCAxLjUtMTMuNCA3LjNhMzcgMzcgMCAwIDEtMTkuNiAxMS43Yy0yLjUuNS02LjYgMi40LTkgNC4zLTExLjUgOC42LTUuNy04IDcuNy0yMi4yIDEyLTEyLjcgOC41LTE1LjQtNy01LjUtMTUuOCAxMC4xLTI0IDEzLjQtMzUuNyAxNC04LjkuNi0xMC42LjQtMTAuNi0xLjMgMC0xLjIgMS4zLTIuNiAzLTMuMnM2LjMtNC4zIDEwLjMtOCAxMC03LjggMTMuMy05YzE0LjUtNS40IDE1LjYtNiAxMi43LTcuMi0xLjUtLjYtNi41LTEuMS0xMS4zLTEuMi04IDAtOS4xLjMtMTcuNSA2LTUgMy4yLTkuNCA2LTkuOSA2cy0yLjguOC01LjEgMS44YTgxIDgxIDAgMCAxLTI1LjEgNGMtMi4yLTEuNC0xLTQuNiAyLjItNi4xIDEuOS0uOCAzLjQtMiAzLjQtMi42di0yLjJjMC0uNS00LjItMS05LjMtMS01LjQgMC0xMC0uNi0xMC44LTEuNS0yLjctMi43LS40LTUuOCA0LjEtNS44czkuMy0yIDkuMy00YzAtLjYtMy4zLTEuOC03LjMtMi43LTguMy0xLjctMTQuMi01LjYtMTItNy45IDEuMS0xIDMtLjkgNi43LjcgNC4yIDEuOCA4LjcgMiAyMi45IDEuN2E3MyA3MyAwIDAgMCAxOS0yYzEuMS0xIDAtMy0zLjYtNi45QTExMSAxMTEgMCAwIDEgODkgMzQwYy0zLjUtNS4yLTkuMy04LjctMTktMTEuNi0yLjItLjYtNC0xLjctNC0yLjQgMC0zLjcgMjAuOC0xLjIgMzAgMy41IDIuNiAxLjMgOCA1IDEyIDguNCAxNi41IDEzLjYgMjIuNyAxNyAzNyAxOS43IDYgMS4yIDcuNiAxIDEzLTEuNyA2LjMtMy4yIDcuMy02LjEgMS45LTUuNi0xLjguMi03LjUuNS0xMi43LjctOSAuMy05LjggMC0xNy4zLTQuOWExMjIgMTIyIDAgMCAxLTE2LjYtMTQuMmMtMTEtMTEuNC0xNy42LTEzLjktMzUuMy0xMy40YTQyIDQyIDAgMCAxLTE3LjItMS44Yy02LTIuNi02LjgtMi4yLTQuNiAyLjUgMi41IDUuNS42IDUuNC03LS40cS03LjItNS41LTExLjMtNS41YTM3IDM3IDAgMCAxLTIxLjItMTAuOUEzNSAzNSAwIDAgMSA4IDI4MS4yYTYyIDYyIDAgMCAwLTYtMjMuNGMtMi43LTUuMy0yLjUtOC41LjYtOC41cTIuNS0uMSA3LjIgOC41YTUzIDUzIDAgMCAwIDYuOCAxMC4xYzEuNiAxLjQgMi4xIDEgMi45LTIuMS41LTIuMSAxLjctNS40IDIuNy03LjQgMS41LTMgMS40LTQuNy0xLTEyLjZhNTMgNTMgMCAwIDEgMi4xLTM2LjZjNi4zLTE0LjkgOC4yLTI0LjMgNi4yLTMxLjVxLTEuNi02LjItLjMtNy41YzMuMi0zLjEgMTIuNSAxMC4zIDE0LjEgMjAuM2wxIDUuNyA0LjgtMWMyLjctLjUgNi42LTEgOC42LS44bDMuOC4yLTEuMS0xMS42Yy0yLjctMjktLjgtMzguOCA5LjQtNTEuNCAyLjUtMyA0LjgtNi44IDUtOC4zcS43LTIuNSAzLjctM2MyLjktLjUgMy4xLS4yIDIuMyAzLjMtMyAxMi42LTMuMiAxNC40LTEuNCAxNy43IDIuNSA0LjcgMTAuNCAxMy40IDEyLjEgMTMuNC44IDAgMi40LTUgMy42LTExIDMuNC0xNy42IDE4LjMtNDUgMjEuNS0zOS44LjQuNy0uMiA0LjktMS40IDkuM2E0NyA0NyAwIDAgMCAxMi40IDQzLjhjNS42IDUuNiA5LjcgNy4zIDkuNyA0IDAtNC44LTQuNS0xNi4yLTcuOS0yMGwtMy44LTQuMiAzLjgtNi44YzMuNy02LjcgNi45LTE3LjIgMTEuMy0zNy4zIDEuMy01LjkgMy44LTE0LjMgNS42LTE4LjcgMi40LTYuMiAzLTEwIDIuOC0xNi41LS41LTExIDEuOC0xMi4yIDUuNy0zLjMgMy4zIDcuNCA0IDIzLjYgMS42IDM0LjEtLjggMy42LS45IDYuNC0uMiA2LjRzMy0yLjkgNS4yLTYuM2MzLTQuNiA0LTcuOSA0LTEyLjUgMC0zLjkuNy02LjkgMi03LjkgMi43LTIuMyAzLS44IDMuNiAxOSAuMyAxMC4yIDEgMTcuNiAyIDE4LjUgMS41IDEuNSAxLjcuNCAzLjctMTcuMiAxLjYtMTQgNS0yNy41IDkuNC0zN2E1OCA1OCAwIDAgMCA1LjMtMTcuNWMuNy04LjYgMS05LjEgNC04IDIgLjggMi4yIDIuNyAxLjUgMTUuOS0uNCA4LjItMS40IDIxLTIuMiAyOC41LTEuMyAxMS41LTEuMiAxNC42LjYgMjAuOCAyLjIgNy42IDE1LjUgMjggMTYuNCAyNS4yLjMtMS0xLTcuNC0zLTE0LjRhNDcgNDcgMCAwIDEgMS41LTM2LjJjNi42LTE3LjQgNy43LTIzLjkgNi0zMy41LTEuNi0xMC0uMi0xMy42IDMuNi04LjMgMS4yIDEuNyA0IDUuMyA2LjMgOCA2LjUgNy42IDcuNiAxMC42IDcuNyAyMS44LjEgNS43LjYgMTAuNCAxLjEgMTAuNCAxLjIgMCA0LjgtMTIuNSA1LjgtMjAuOHExLTYuOS0xLjItMTQuMmE1MSA1MSAwIDAgMS0uOS0yNS42cTEuMy0zLjUgNC43LTMuNGMzLjggMCAzLjkuMiAyIDctMS4zIDQuNC0xIDYgMiAxMmExNDAgMTQwIDAgMCAwIDYgMTFjMy43IDUuOCA3IDIzLjQgNS45IDMxLjZxLTEuNiAxMi4xIDUtLjdjNC4zLTguNCA2LjYtMTkuNyA1LTI1LTEuOS02LjgtMS41LTEyLjguOS0xMy43QzI3MyAyMSAyNzggMzIuNiAyODAgNDVhNzEgNzEgMCAwIDAgMiA5LjdjLjEgMCAyLjgtMy42IDUuOC03LjkgNi45LTkuOCAxNC43LTE2LjkgMTYuNi0xNXExLjQgMS4zLTMuNiAxMC43Yy00IDcuNi00LjkgMTAuOC00LjkgMTcgMCA5LjYuOCAxMi4xIDcgMjMuMnE5IDE1LjggOSAzNi40Yy4xIDEyIDEuNSAxMi44IDYuNiAzLjYgMi43LTQuOCAzLjItNy42IDMuNC0xOC41IDAtMTEuNi0uMy0xNC00LjMtMjQtNC41LTExLjQtNC42LTEyLjItMi4xLTI3LjkuOC01LjMgNC4xLTUuNyA1LjItLjYgMS44IDguNCA2LjQgMTUuNSAxNi42IDI1LjIgMTEuNyAxMS4xIDE1LjQgMTcuNCAxNyAyOC40LjYgNCAxLjYgNy4yIDIuMyA3LjEgMS42LS4zIDYtMTQuNyA2LTE5LjUgMC0yLTEuMi02LjctMi44LTEwLjMtMy03LTIuNS0xMSAxLjItMTAuNCAyLjcuNiAxMSAxNS40IDE0LjYgMjYgMS40IDQuMiAzLjIgNy45IDQgOC4xLjkuMyAyLjYtMS41IDMuOC0zLjkgMy02IDguNi0xMS43IDExLjUtMTEuN3MzLjEgNCAuNSAxNC44YTQ5IDQ5IDAgMCAwIDcuNCAzOS4zIDU0IDU0IDAgMCAxIDUuNCA5LjljMi43IDcuNiAzLjcgMy44IDMuNC0xMi40LS4zLTE2LS4yLTE2LjUgNC4yLTI1LjMgNi4zLTEzIDEwLTEyLjEgNi44IDEuNWEzOCAzOCAwIDAgMCA1LjkgMjdjNS4xIDguNiA4IDIyLjQgNy44IDM3LjVhNzQgNzQgMCAwIDEtNi44IDMwYy0zLjggOS41LS45IDkuNSA2LjcgMHExMC44LTEzLjcgMTIuOC0yOS4zYzEuMy0xMS4xIDQuMi0xMS40IDctLjcgMSA0LjIgMi42IDcuNyAzLjQgNy43IDIuMyAwIDQuOC02LjUgNi0xNS45IDEuMS04LjkgMi42LTExLjggNS4zLTEwLjEgMS43IDEgMS40IDYuNi0xLjQgMjQuNS0xLjYgMTAuOC0xLjUgMTEuNyAzLjYgMjggMy41IDEwLjggMy41IDExLjQgMS45IDIzLjMtMiAxNC40LTguNCAyOS41LTE1IDM1LjUtMi40IDIuMi00LjkgNC01LjQgNC0xLjkgMC0xLjEtNC4zIDEuNi0xMGE0OSA0OSAwIDAgMCA0LjYtMjhjLS43LTQuMy0xLjktOC0yLjctOC4zLS43LS4yLTIgMi4zLTMgNS41LTIgNy42LTguMyAxNC45LTE0LjYgMTYuOS0xMC40IDMuMy0yMC44IDEwLjUtMTguNSAxMi44LjMuMyAyLjEtLjEgNC4xLS45IDQuNy0xLjggOS43LTEuNyAxMC44LjEuNi45LTIgNC4xLTUuOSA3LjUtMy43IDMuMy02LjggNy02LjggOC4zIDAgMi4xLjkgMi4zIDYuMSAxLjcgMy40LS4zIDEwLjIuMSAxNS4yIDEgMTYuNSAzLjIgMjcuMS0uNyAzMy0xMkEyMiAyMiAwIDAgMCA0ODEgMjYyYy0uMy01LjQgMC02LjcgMi03IDIuMS0uNSAyLjMuOSAyLjMgMTQuNCAwIDI0LjctNi4xIDM2LjctMjIuMiA0My4yLTcuNyAzLjEtOS44IDMuMy0yNy40IDMuMS0yMC45LS4zLTI2LjMgMS4yLTI5LjMgNy42LTQuMyA5LjUgOC41IDEyLjMgMTcuNyAzLjkgNi40LTYgOC45LTIuNiAzLjkgNS41LTMgNC43LTE2IDExLjMtMjIuNiAxMS4zLTE0LjUgMC0yMS42IDQtMTYuNiA5LjQgNC4yIDQuNyAyNSAyLjggMzYuOS0zLjRsNi40LTMuMiAyIDUuMmMyLjQgNiA3LjcgOC41IDE0LjggNy4yIDMuNi0uNyA0LjQtLjQgNC40IDEuNCAwIDQuMS04LjYgNi40LTIwLjIgNS40LTguNy0uOC0xMC41LS42LTExLjIgMS0xLjIgMy4zIDEuNyA3LjQgNiA4LjNxNC4zLjkgNC4xIDMuN2MwIDIuNi0uNSAyLjctOS44IDEuOS0xMS42LTEtMjAuNyAxLjUtMjQuNyA2LjZxLTUuMiA2LjYtMTEuMy0xLjRhMTkgMTkgMCAwIDAtMjItNS40Yy02LjMgMi41LTguNyAxLjYtMTAtNC0xLjQtNS4zLTEwLjQtNi40LTEzLjQtMS43cS0xLjUgMi40IDAgNC42YTY4IDY4IDAgMCAwIDI0LjYgMTUuNmMzLjIuNSA1LjMgMS42IDUuMyAyLjdxMCA0LjItMTEuNiAyLjdjLTUuOS0uOC03LjctLjQtMTEuOCAyLjEtNCAyLjUtNS4xIDIuNy02IDEuMmE3IDcgMCAwIDEtMS4zLTIuOWMwLTIuNS0xMC0xMS43LTE0LjItMTMtNS41LTEuOS0xMy4yLS43LTE0LjMgMi0uOSAyLjMuMyA2LjIgMi4zIDcuNSAzIDItLjYgNC44LTcuMyA1LjdhMzcgMzcgMCAwIDAtOCAxLjZjLS42LjMuMiAyLjcgMS43IDUuMnMyLjMgNS4yIDEuOCA2Yy0xLjcgMi44LTcuNCAxLjItMTIuNy0zLjUtNC0zLjYtNi42LTUtMTAuMi01LTQuNS0uMi01LjEuMy04IDYtMS44IDMuMy0yLjggNy0yLjQgOC4xIDEgMi44IDEwIDYuNCAxOCA3LjMgNy4yLjkgMjAtMS41IDI2LjYtNSA0LTIgOS0yLjUgMzMuMS0zIDI4LjEtLjYgMjguNi0uNiAzNCAyLjYgNC41IDIuNSA3LjUgMy4xIDE1LjYgMy4yIDguNiAwIDEwLjQuNCAxMi41IDIuOCAzIDMuNCA3LjIgMyAyOS41LTIuNSAyMC43LTUuMyAyOC43LTYuMiAzMi0zLjkgNC4xIDMgMS4yIDQuNS0xMSA1LjItMTYuNCAxLTM0LjcgOS4zLTIzLjMgMTAuNiAyLjEuMyAzLjYgMS4yIDMuNiAyLjQgMCAxLjctMS43IDItOSAxLjYtOC0uNC05LjQtLjEtMTMgMy0zLjIgMi42LTUgMy4yLTcuNyAyLjUtMi0uNS0xMi4xLTEtMjIuNi0xaC0xOWwtMS4yLTMuN2MtMS42LTQuNC0zLjItNC41LTExLjgtMS4yYTE1MSAxNTEgMCAwIDEtMTUuOCA0LjhjLTkuMSAyLjItOS43IDIuMi0xMy4zLS4xLTMtMi02LjQtMi41LTE4LjctMi41LTE1LjMgMC0yMC4zIDEuNC0xNyA0LjggMi41IDIuNCAxMy4xIDMuOCAxOCAyLjUgNi0xLjggNy45LjMgNCA0LjQtMy43IDQtMy43IDQuNyAxLjMgOS44IDguMiA4LjUtLjQgMTAtMTAuNyAxLjgiIHN0eWxlPSJmaWxsOiNmZmYiLz48cGF0aCBkPSJNMzAyLjggNDY4Yy0zLjctMy02LjgtNS45LTYuOC02LjUgMC0yLTYuOC00LjItMTMuMi00LjItNC43IDAtNyAuNy04LjggMi43LTMuMSAzLjUtMy45IDMuNC0xMC42LTEuMS0xMC40LTctMTYuNS04LjYtMzEuMy04LTE0LjIuNi0xOS4zIDIuNS0xNC4yIDUuNiA2LjIgMy43IDkuNCA3LjMgOCA4LjgtMSAxLTQuMy41LTEyLTJhNDkgNDkgMCAwIDAtMTcuOS0zLjFjLTQgLjItOS40LS40LTEyLTEuMi05LjYtMy4yLTE4LjItMi42LTI0LjIgMS40YTI5IDI5IDAgMCAxLTEzLjIgNCA4MiA4MiAwIDAgMC0xNiAzLjZjLTguOCAzLjEtMjIgMy41LTI3LjQuNy0yLjEtMS4xLTYuNy0yLTEwLjItMi01LjMgMC02LjMtLjQtNi4zLTIuNiAwLTMuNCA5LjEtNC4zIDE1LjgtMS41YTUzIDUzIDAgMCAwIDMyLjgtMS40YzkuMi0zLjcgMTEtNyA0LjctOC4zYTEyIDEyIDAgMCAwLTYuNy40Yy00LjcgMi42LTYuNiAxLjctNi42LTMuMiAwLTMuMy0xLTUuMi0zLTYuNy0zLjUtMi40LTEyLjgtMi43LTE3LjctLjUtMi45IDEuMy00LjIgMS4yLTcuMy0uNy01LjktMy40LTEyLTIuOC0xNi42IDEuNy03LjYgNy4zLTI3IDEyLjYtMjUuOSA3LjIuNC0xLjcgMi44LTIuOCA4LjItMy45cTEyLjYtMi41IDkuNS01LjhjLTMuNC0zLjMtMzYuNy03LTQ2LjYtNS4ybC03LjggMS40Yy00LjguOC0zLjgtMyAxLjQtNS4xIDQuMy0xLjkgOC43LTIgMjguMy0xLjQgMjAuNS43IDI0LjQuNSAzMi44LTEuOSA4LjYtMi4zIDExLjUtMi41IDI4LjEtMS40IDEwLjIuNyAxOS4yLjkgMTkuOS40czgtMS4yIDE2LTEuNmE4NSA4NSAwIDAgMCAyNy4yLTUuMmMxMS40LTQgMTMuNS00LjMgMjIuMi0zLjQgMTIuMyAxLjEgMTUuMy0uMiAxNS4zLTcgMC0xMS04LjktMTguNC0yMC40LTE3LjMtNS42LjUtNy40IDEuNS0xMy40IDcuM2EzNyAzNyAwIDAgMS0xOS42IDExLjdjLTIuNS41LTYuNiAyLjQtOSA0LjMtMTEuNSA4LjYtNS43LTggNy43LTIyLjIgMTItMTIuNyA4LjUtMTUuNC03LTUuNS0xNS44IDEwLjEtMjQgMTMuNC0zNS43IDE0LTguOS42LTEwLjYuNC0xMC42LTEuMyAwLTEuMiAxLjMtMi42IDMtMy4yczYuMy00LjMgMTAuMy04IDEwLTcuOCAxMy4zLTljMTQuNS01LjQgMTUuNi02IDEyLjctNy4yLTEuNS0uNi02LjUtMS4xLTExLjMtMS4yLTggMC05LjEuMy0xNy41IDYtNSAzLjItOS40IDYtOS45IDZzLTIuOC44LTUuMSAxLjhhODEgODEgMCAwIDEtMjUuMSA0Yy0yLjItMS40LTEtNC42IDIuMi02LjEgMS45LS44IDMuNC0yIDMuNC0yLjZ2LTIuMmMwLS41LTQuMi0xLTkuMy0xLTUuNCAwLTEwLS42LTEwLjgtMS41LTIuNy0yLjctLjQtNS44IDQuMS01LjhzOS4zLTIgOS4zLTRjMC0uNi0zLjMtMS44LTcuMy0yLjctOC4zLTEuNy0xNC4yLTUuNi0xMi03LjkgMS4xLTEgMy0uOSA2LjcuNyA0LjIgMS44IDguNyAyIDIyLjkgMS43YTczIDczIDAgMCAwIDE5LTJjMS4xLTEgMC0zLTMuNi02LjlBMTExIDExMSAwIDAgMSA4OSAzNDBjLTMuNS01LjItOS4zLTguNy0xOS0xMS42LTIuMi0uNi00LTEuNy00LTIuNCAwLTMuNyAyMC44LTEuMiAzMCAzLjUgMi42IDEuMyA4IDUgMTIgOC40IDE2LjUgMTMuNiAyMi43IDE3IDM3IDE5LjcgNiAxLjIgNy42IDEgMTMtMS43IDYuMy0zLjIgNy4zLTYuMSAxLjktNS42LTEuOC4yLTcuNS41LTEyLjcuNy05IC4zLTkuOCAwLTE3LjMtNC45YTEyMiAxMjIgMCAwIDEtMTYuNi0xNC4yYy0xMS0xMS40LTE3LjYtMTMuOS0zNS4zLTEzLjRhNDIgNDIgMCAwIDEtMTcuMi0xLjhjLTYtMi42LTYuOC0yLjItNC42IDIuNSAyLjUgNS41LjYgNS40LTctLjRxLTcuMi01LjUtMTEuMy01LjVhMzcgMzcgMCAwIDEtMjEuMi0xMC45QTM1IDM1IDAgMCAxIDggMjgxLjJhNjIgNjIgMCAwIDAtNi0yMy40Yy0yLjctNS4zLTIuNS04LjUuNi04LjVxMi41LS4xIDcuMiA4LjVhNTMgNTMgMCAwIDAgNi44IDEwLjFjMS42IDEuNCAyLjEgMSAyLjktMi4xLjUtMi4xIDEuNy01LjQgMi43LTcuNCAxLjUtMyAxLjQtNC43LTEtMTIuNmE1MyA1MyAwIDAgMSAyLjEtMzYuNmM2LjMtMTQuOSA4LjItMjQuMyA2LjItMzEuNXEtMS42LTYuMi0uMy03LjVjMy4yLTMuMSAxMi41IDEwLjMgMTQuMSAyMC4zbDEgNS43IDQuOC0xYzIuNy0uNSA2LjYtMSA4LjYtLjhsMy44LjItMS4xLTExLjZjLTIuNy0yOS0uOC0zOC44IDkuNC01MS40IDIuNS0zIDQuOC02LjggNS04LjNxLjctMi41IDMuNy0zYzIuOS0uNSAzLjEtLjIgMi4zIDMuMy0zIDEyLjYtMy4yIDE0LjQtMS40IDE3LjcgMi41IDQuNyAxMC40IDEzLjQgMTIuMSAxMy40LjggMCAyLjQtNSAzLjYtMTEgMy40LTE3LjYgMTguMy00NSAyMS41LTM5LjguNC43LS4yIDQuOS0xLjQgOS4zYTQ3IDQ3IDAgMCAwIDEyLjQgNDMuOGM1LjYgNS42IDkuNyA3LjMgOS43IDQgMC00LjgtNC41LTE2LjItNy45LTIwbC0zLjgtNC4yIDMuOC02LjhjMy43LTYuNyA2LjktMTcuMiAxMS4zLTM3LjMgMS4zLTUuOSAzLjgtMTQuMyA1LjYtMTguNyAyLjQtNi4yIDMtMTAgMi44LTE2LjUtLjUtMTEgMS44LTEyLjIgNS43LTMuMyAzLjMgNy40IDQgMjMuNiAxLjYgMzQuMS0uOCAzLjYtLjkgNi40LS4yIDYuNHMzLTIuOSA1LjItNi4zYzMtNC42IDQtNy45IDQtMTIuNSAwLTMuOS43LTYuOSAyLTcuOSAyLjctMi4zIDMtLjggMy42IDE5IC4zIDEwLjIgMSAxNy42IDIgMTguNSAxLjUgMS41IDEuNy40IDMuNy0xNy4yIDEuNi0xNCA1LTI3LjUgOS40LTM3YTU4IDU4IDAgMCAwIDUuMy0xNy41Yy43LTguNiAxLTkuMSA0LTggMiAuOCAyLjIgMi43IDEuNSAxNS45LS40IDguMi0xLjQgMjEtMi4yIDI4LjUtMS4zIDExLjUtMS4yIDE0LjYuNiAyMC44IDIuMiA3LjYgMTUuNSAyOCAxNi40IDI1LjIuMy0xLTEtNy40LTMtMTQuNGE0NyA0NyAwIDAgMSAxLjUtMzYuMmM2LjYtMTcuNCA3LjctMjMuOSA2LTMzLjUtMS42LTEwLS4yLTEzLjYgMy42LTguMyAxLjIgMS43IDQgNS4zIDYuMyA4IDYuNSA3LjYgNy42IDEwLjYgNy43IDIxLjguMSA1LjcuNiAxMC40IDEuMSAxMC40IDEuMiAwIDQuOC0xMi41IDUuOC0yMC44cTEtNi45LTEuMi0xNC4yYTUxIDUxIDAgMCAxLS45LTI1LjZRMjQwIDAgMjQzLjMgMGMzLjggMCAzLjkuMiAyIDctMS4zIDQuNC0xIDYgMiAxMmExNDAgMTQwIDAgMCAwIDYgMTFjMy43IDUuOCA3IDIzLjQgNS45IDMxLjZxLTEuNiAxMi4xIDUtLjdjNC4zLTguNCA2LjYtMTkuNyA1LTI1LTEuOS02LjgtMS41LTEyLjguOS0xMy43QzI3MyAyMSAyNzggMzIuNiAyODAgNDVhNzEgNzEgMCAwIDAgMiA5LjdjLjEgMCAyLjgtMy42IDUuOC03LjkgNi45LTkuOCAxNC43LTE2LjkgMTYuNi0xNXExLjQgMS4zLTMuNiAxMC43Yy00IDcuNi00LjkgMTAuOC00LjkgMTcgMCA5LjYuOCAxMi4xIDcgMjMuMnE5IDE1LjggOSAzNi40Yy4xIDEyIDEuNSAxMi44IDYuNiAzLjYgMi43LTQuOCAzLjItNy42IDMuNC0xOC41IDAtMTEuNi0uMy0xNC00LjMtMjQtNC41LTExLjQtNC42LTEyLjItMi4xLTI3LjkuOC01LjMgNC4xLTUuNyA1LjItLjYgMS44IDguNCA2LjQgMTUuNSAxNi42IDI1LjIgMTEuNyAxMS4xIDE1LjQgMTcuNCAxNyAyOC40LjYgNCAxLjYgNy4yIDIuMyA3LjEgMS42LS4zIDYtMTQuNyA2LTE5LjUgMC0yLTEuMi02LjctMi44LTEwLjMtMy03LTIuNS0xMSAxLjItMTAuNCAyLjcuNiAxMSAxNS40IDE0LjYgMjYgMS40IDQuMiAzLjIgNy45IDQgOC4xLjkuMyAyLjYtMS41IDMuOC0zLjkgMy02IDguNi0xMS43IDExLjUtMTEuN3MzLjEgNCAuNSAxNC44YTQ5IDQ5IDAgMCAwIDcuNCAzOS4zIDU0IDU0IDAgMCAxIDUuNCA5LjljMi43IDcuNiAzLjcgMy44IDMuNC0xMi40LS4zLTE2LS4yLTE2LjUgNC4yLTI1LjMgNi4zLTEzIDEwLTEyLjEgNi44IDEuNWEzOCAzOCAwIDAgMCA1LjkgMjdjNS4xIDguNiA4IDIyLjQgNy44IDM3LjVhNzQgNzQgMCAwIDEtNi44IDMwYy0zLjggOS41LS45IDkuNSA2LjcgMHExMC44LTEzLjcgMTIuOC0yOS4zYzEuMy0xMS4xIDQuMi0xMS40IDctLjcgMSA0LjIgMi42IDcuNyAzLjQgNy43IDIuMyAwIDQuOC02LjUgNi0xNS45IDEuMS04LjkgMi42LTExLjggNS4zLTEwLjEgMS43IDEgMS40IDYuNi0xLjQgMjQuNS0xLjYgMTAuOC0xLjUgMTEuNyAzLjYgMjggMy41IDEwLjggMy41IDExLjQgMS45IDIzLjMtMiAxNC40LTguNCAyOS41LTE1IDM1LjUtMi40IDIuMi00LjkgNC01LjQgNC0xLjkgMC0xLjEtNC4zIDEuNi0xMGE0OSA0OSAwIDAgMCA0LjYtMjhjLS43LTQuMy0xLjktOC0yLjctOC4zLS43LS4yLTIgMi4zLTMgNS41LTIgNy42LTguMyAxNC45LTE0LjYgMTYuOS0xMC40IDMuMy0yMC44IDEwLjUtMTguNSAxMi44LjMuMyAyLjEtLjEgNC4xLS45IDQuNy0xLjggOS43LTEuNyAxMC44LjEuNi45LTIgNC4xLTUuOSA3LjUtMy43IDMuMy02LjggNy02LjggOC4zIDAgMi4xLjkgMi4zIDYuMSAxLjcgMy40LS4zIDEwLjIuMSAxNS4yIDEgMTYuNSAzLjIgMjcuMS0uNyAzMy0xMkEyMiAyMiAwIDAgMCA0ODEgMjYyYy0uMy01LjQgMC02LjcgMi03IDIuMS0uNSAyLjMuOSAyLjMgMTQuNCAwIDI0LjctNi4xIDM2LjctMjIuMiA0My4yLTcuNyAzLjEtOS44IDMuMy0yNy40IDMuMS0yMC45LS4zLTI2LjMgMS4yLTI5LjMgNy42LTQuMyA5LjUgOC41IDEyLjMgMTcuNyAzLjkgNi40LTYgOC45LTIuNiAzLjkgNS41LTMgNC43LTE2IDExLjMtMjIuNiAxMS4zLTE0LjUgMC0yMS42IDQtMTYuNiA5LjQgNC4yIDQuNyAyNSAyLjggMzYuOS0zLjRsNi40LTMuMiAyIDUuMmMyLjQgNiA3LjcgOC41IDE0LjggNy4yIDMuNi0uNyA0LjQtLjQgNC40IDEuNCAwIDQuMS04LjYgNi40LTIwLjIgNS40LTguNy0uOC0xMC41LS42LTExLjIgMS0xLjIgMy4zIDEuNyA3LjQgNiA4LjNxNC4zLjkgNC4xIDMuN2MwIDIuNi0uNSAyLjctOS44IDEuOS0xMS42LTEtMjAuNyAxLjUtMjQuNyA2LjZxLTUuMiA2LjYtMTEuMy0xLjRhMTkgMTkgMCAwIDAtMjItNS40Yy02LjMgMi41LTguNyAxLjYtMTAtNC0xLjQtNS4zLTEwLjQtNi40LTEzLjQtMS43cS0xLjUgMi40IDAgNC42YTY4IDY4IDAgMCAwIDI0LjYgMTUuNmMzLjIuNSA1LjMgMS42IDUuMyAyLjdxMCA0LjItMTEuNiAyLjdjLTUuOS0uOC03LjctLjQtMTEuOCAyLjEtNCAyLjUtNS4xIDIuNy02IDEuMmE3IDcgMCAwIDEtMS4zLTIuOWMwLTIuNS0xMC0xMS43LTE0LjItMTMtNS41LTEuOS0xMy4yLS43LTE0LjMgMi0uOSAyLjMuMyA2LjIgMi4zIDcuNSAzIDItLjYgNC44LTcuMyA1LjdhMzcgMzcgMCAwIDAtOCAxLjZjLS42LjMuMiAyLjcgMS43IDUuMnMyLjMgNS4yIDEuOCA2Yy0xLjcgMi44LTcuNCAxLjItMTIuNy0zLjUtNC0zLjYtNi42LTUtMTAuMi01LTQuNS0uMi01LjEuMy04IDYtMS44IDMuMy0yLjggNy0yLjQgOC4xIDEgMi44IDEwIDYuNCAxOCA3LjMgNy4yLjkgMjAtMS41IDI2LjYtNSA0LTIgOS0yLjUgMzMuMS0zIDI4LjEtLjYgMjguNi0uNiAzNCAyLjYgNC41IDIuNSA3LjUgMy4xIDE1LjYgMy4yIDguNiAwIDEwLjQuNCAxMi41IDIuOCAzIDMuNCA3LjIgMyAyOS41LTIuNSAyMC43LTUuMyAyOC43LTYuMiAzMi0zLjkgNC4xIDMgMS4yIDQuNS0xMSA1LjItMTYuNCAxLTM0LjcgOS4zLTIzLjMgMTAuNiAyLjEuMyAzLjYgMS4yIDMuNiAyLjQgMCAxLjctMS43IDItOSAxLjYtOC0uNC05LjQtLjEtMTMgMy0zLjIgMi42LTUgMy4yLTcuNyAyLjUtMi0uNS0xMi4xLTEtMjIuNi0xaC0xOWwtMS4yLTMuN2MtMS42LTQuNC0zLjItNC41LTExLjgtMS4yYTE1MSAxNTEgMCAwIDEtMTUuOCA0LjhjLTkuMSAyLjItOS43IDIuMi0xMy4zLS4xLTMtMi02LjQtMi41LTE4LjctMi41LTE1LjMgMC0yMC4zIDEuNC0xNyA0LjggMi41IDIuNCAxMy4xIDMuOCAxOCAyLjUgNi0xLjggNy45LjMgNCA0LjQtMy43IDQtMy43IDQuNyAxLjMgOS44IDguMiA4LjUtLjQgMTAtMTAuNyAxLjhtLTE0OC41LTExLjVjLS41LS40LTItLjQtMy4yIDAtMiAuOC0yIDEuMi0uNCAyLjIgMiAxLjIgNS4yLS42IDMuNi0yLjJtNC05LjNjLjMtLjktMS40LTIuMi0zLjgtMy04LjYtMy0xMi42LS44LTUuNSAzIDQgMi4zIDguNSAyLjMgOS4zIDBtMjguOS0yYTM4IDM4IDAgMCAxIDguNy0xLjJjNS42IDAgOS4zLTEuOCA2LjgtMy4zLTMtMS45LTIwLjUtMS4xLTI1LjcgMS0xMS4xIDQuNy0yLjcgNy42IDEwLjIgMy41bS0xNC45LTUuMyA0LjQtMi44LTYuNyAxYy03LjkgMS05LjYgMS44LTcuMSAzLjQgMi43IDEuNyA0LjYgMS40IDkuNC0xLjZtODkuNi0yLjJjLS41LTIuOC0xLjItNS42LTEuNi02LjItLjctMS4yLTQuMyAyLjctNC4zIDQuNyAwIDEgNS4zIDYuNSA2LjMgNi41LjMgMCAwLTIuMy0uNC01bTgzLjMgMi40YzQuOC0yLjYgMi4zLTMuMS00LjItMS01IDEuOC02LjkgMS44LTExLjguM3EtOS0yLjUtOS4yLjZjMCAyLjkgMTkuOSAzIDI1LjIgMG0zMSAxLjJjLjkgMCAwLTEuMi0xLjktMi42LTQuMi0zLjMtNS0zLjQtNS0uM3EuMSA0LjkgMy43IDMuNmMxLS4zIDIuNS0uNyAzLjMtLjdtLTEzMy4xLTRhMzUgMzUgMCAwIDAgMTAuOC02LjljMi4zLTMuMyAyLjgtOSAuOC05cS0xLjMgMC0xLjQgMS4yYzAgMi42LTcuNCA5LjgtMTIuNSAxMi0zIDEuNC02LjcgMy40LTguMSA0LjYtNC41IDMuNS42IDIuNiAxMC40LTEuOG0tMzMuMSAxLjRhNCA0IDAgMCAwLTIuNy0xLjRxLTEuOC4xLTIgMS40YzAgLjcgMS4zIDEuMyAyLjggMS4zczIuNC0uNiAxLjktMS4zbTE4LjItNDFjLjctMTItMS40LTE2LjMtMTIuMi0yNS43LTYuNC01LjUtOC4zLTguMi05LjUtMTIuOC0uOC0zLjMtMi02LjItMi41LTYuNS00LTIuNS01LjggMTMuNC0yLjIgMjAuMiAxIDIuMSA1LjYgNyAxMC4xIDExIDQuNSAzLjggOS40IDkuNCAxMC44IDEyLjJxNC44IDkuMiA1LjUgMS42bTM4LjQtLjNjMi0xLjUgNy4xLTMuNiAxMS4zLTQuNiAxMy41LTMuNiAyMy45LTExLjYgMjUtMTkuNXEuOS03LjUtMTEuOC43YTM1IDM1IDAgMCAxLTE2IDYuMWMtMTAuMyAxLjUtMTQuNSA0LTE1LjYgOS40LTEgNC44LjIgMTAuNSAyLjEgMTAuNS43IDAgMy0xLjIgNS0yLjZtNTkuMi0xOS4zYy40LTEgLjQtNCAwLTYuNnEtMS41LTkgMTAuOC0xOC4xYzYuMy00LjcgOC41LTEwLjcgMy45LTEwLjctMy43IDAtMjAuNSAxNC42LTIxLjIgMTguNWExMjIgMTIyIDAgMCAxLTIuNyA5LjZjLTEgMy40LTIgNi45LTIgNy43IDAgMi4zIDEwLjMgMS45IDExLjItLjRtLTU4LjctOC45YzUuNy0yIDExLjctNC42IDEzLjMtNS43IDEyLjUtOC43IDExLjctMTAuNC00LjQtOS4zLTguNy42LTEyLjUuNC0xNC0uOHEtNC40LTQtOC45IDZjLTMuMyA3LjUtMi41IDE2LjIgMS4zIDE0LjV6bS0yOS0zLjVjLjMtMiAxLjctNy42IDIuOC0xMi4zbDIuMi04LjYtMy45LTIuN2MtMi4xLTEuNS03LjctNi41LTEyLjQtMTEuMXMtOS4xLTguMy05LjctOC4zYy0yLjMgMC0xLjEgMjEuOCAxLjQgMjcuNCAyLjIgNC44IDE1LjQgMTkuMSAxNy44IDE5LjIuNSAwIDEuMy0xLjYgMS43LTMuNm0tNTIuOC0yLjhxMC0xLTEuMi0yLjNhMzMgMzMgMCAwIDEtMi44LTEwYy0zLjYtMTkuNS02LjQtMjYuNS0xMy0zMi44YTQxIDQxIDAgMCAwLTI0LTEwLjVjLTEwLTEuNi0xMS4yLTIuMi0xNy4zLTcuNy02LjktNi4zLTYuOS0zLjkgMCA1LjMgNS4zIDYuOCAxMCA5LjcgMTUuOSA5LjhhNDAgNDAgMCAwIDEgMjAuNSA4LjRjNC41IDMuNiA5LjEgMTIgOC4yIDE0LjgtMSAyLjcgNCAxNy44IDcuMiAyMS45IDMgMy44IDYuNSA1LjUgNi41IDMuMW0xNjktMi43YzEzLTQgMjAtOS44IDI1LjEtMjAuOCAxLjQtMi45IDUuMS04IDguNC0xMS4zIDMuMi0zLjQgNy43LTkuMSAxMC0xMi44IDIuMS0zLjYgNi44LTEwIDEwLjItMTQgNi42LTcuOCAxMS44LTE5LjMgOS43LTIxLjQtMS40LTEuNC0xMiA1LjctMTMuMiA4LjgtMSAyLjQtNS44IDIuNi01LjguMyAwLTMuOCA2LjgtMTYgMTIuMS0yMS43YTEzMSAxMzEgMCAwIDEgMTguNy0xNC44YzE0LjQtOS42IDIxLjItMTcuNyAyMS4yLTI1LjMgMC01LjctMS44LTYuNi02LjQtMy41YTEyMiAxMjIgMCAwIDEtMjUuMSAxMi40IDQyIDQyIDAgMCAwLTEzLjQgOC43Yy04LjcgNy45LTcuMSA5LjggMiAyLjUgOS44LTcuNyAxNS40LTUuNiA3LjkgM2ExMzkgMTM5IDAgMCAwLTE4IDI0LjRjLTUuNSA5LjgtNi40IDE0LjEtMy40IDE1LjggNS44IDMuMi41IDE4LTExIDMwLjgtMi4yIDIuNi02LjMgOC05IDEyLjJhNjUgNjUgMCAwIDEtMjMuNiAyMS41Yy0zLjMgMS43LTYuMiA0LTYuNSA1LjMtLjUgMyAuNCAzIDEwLjEgME0zMTUuOCAzNDRjMi41LTEuNSA4LjUtNi42IDEzLjMtMTEuNCA4LjUtOC40IDIyLjQtMTcuOCAyNi4zLTE3LjggMyAwIDIuNCAyLjYtMi44IDEyLjUtNyAxMy41LTQuNSAxMy43IDEwLjIuOCAxMy4zLTExLjggMTUuNi0xNC4zIDE5LTIxIDQuNC04LjYgMi4zLTkuMS03LjUtMS45LTYuNyA1LTcuNCA1LjEtMTYuMyA0LjktNy0uMi05LjQtLjgtOS43LTIuMy0uNS0yLjMgMTIuNi0xNC43IDE5LTE4YTI2IDI2IDAgMCAwIDEyLjUtMTYuNGMyLjMtOC4zIDEuNi00Ny42LS43LTQyLjRhODUgODUgMCAwIDAtMyAxNi41IDYwIDYwIDAgMCAxLTI4IDQ2LjQgMzIgMzIgMCAwIDAtNy45IDcuNSA1NSA1NSAwIDAgMS0yMy44IDIwLjdjLTYgMi45LTEwLjMgNS42LTkuNiA2IDMuMSAyIDI0LjYtNi4zIDI2LTEwIDEtMi42IDUuOS0yLjYgNS45IDAgMCAzLTExIDEzLTE4LjQgMTdhNTAgNTAgMCAwIDEtMTIuMSA0LjJjLTMuMi41LTcuMSAxLjUtOC42IDIuNC0yLjcgMS40LTIuNyAxLjUtLjMgMy4yIDMuNyAyLjcgMTEuNCAyLjMgMTYuNS0uOW0tMjAyLjUtMjcuNWMwLS41LTEuNi01LjYtMy42LTExLjMtMi45LTgtMy4zLTEwLjctMi0xMiAxLjktMS45IDUuNi43IDUuNyA0IDAgNC4yIDcuMyAxNS41IDExIDE3LjNxOC42IDQgLjUtNWE0OCA0OCAwIDAgMS0xMC44LTE5LjRjLS41LTIuMS0yLjUtNy4xLTQuMy0xMS0yLjctNS43LTMtNy41LTEuOC05cTQtNC41IDYuNyAyYTQ0IDQ0IDAgMCAwIDE0LjMgMTcuOGM4LjIgNS4xIDIwLjMgNy4yIDIwLjMgMy41IDAtLjYtNC41LTQtMTAtNy4zYTc1IDc1IDAgMCAxLTI0LjktMjQuOGwtNS41LTEyYTEyMyAxMjMgMCAwIDAtOC4yLTE0LjRjLTUuMy04LTUuNi05LjItMi42LTEwLjMgMi4xLS45IDguNiA0LjIgOC42IDYuNyAwIDIgOC4yIDEwLjEgMTAuMiAxMC4xIDIuMyAwIDIuMi0zLjMtLjEtNy01LTcuNy0xMS4yLTQ4LjctNy43LTUwLjguOC0uNSA1LjQuNCAxMC4xIDEuOSA0LjggMS41IDkuOCAyLjYgMTEuMSAyLjMgMy41LS43IDIuMy01LjUtMy0xMi40cS03LjMtOS42LTE0LTI4LjNjLTMuOS0xMC44LTUuNy0xMi4zLTguOS03LjUtMiAzLTIuNCA2LjgtMi42IDIyLjNhODYgODYgMCAwIDEtMS42IDE5LjhjLTEuOCAxLjgtNC4yLjEtNC4yLTMgMC00LTIuMy00LjMtMy0uNC0xLjggOS4xIDQgMzIuNCA5LjEgMzYuNiAyLjcgMi4yIDIuMyA1LjItLjYgNS4yLTMgMC0xMS04LjYtMTQuOC0xNi0xLjYtMy0zLjQtNS00LTQuNi0xLjkgMS0xLjcgMTQgLjIgMTkuNGE3NiA3NiAwIDAgMCA1LjggMTEuMmM2LjIgOS44IDEzLjEgMjcuNCAxMS41IDI5LTIuNCAyLjQtNSAuMS02LjctNS44YTM1IDM1IDAgMCAwLTkuNS0xMy40Yy0xMy40LTEzLjQtMTcuMi0xOS40LTE5LjMtMzAtMS40LTctNy4yLTcuMi0xMy4xLS43YTMxIDMxIDAgMCAwLTQgMTEuNWMtMS42IDkuNi0uNCAxNyA0LjUgMjYuNGEyNyAyNyAwIDAgMSAyLjYgNi40YzAgMi40LTQgMS4yLTUuNS0xLjdhOTkgOTkgMCAwIDAtNi40LTkgNjAgNjAgMCAwIDEtMTAuMS0yNC40Yy0yLTkuOC02LjMgMS01LjEgMTIuOGE1NCA1NCAwIDAgMCAxMCAyNS44YzMuOCA0LjEgMi4zIDcuNi0yLjggNi41LTYuMy0xLjQtOC42IDIuMS03LjcgMTEuNSAxIDktLjIgMTAuNC01LjggNi40bC00LTIuOHYzLjVjMCA1LjEgNC41IDEyLjkgMTAuNiAxOC40IDggNy4yIDkuNyA2LjYgNi4zLTEuOS0xLTIuNS0xLjYtNS4yLTEuMi02LjIuOC0yLjMgNS0yIDcgLjQgMSAxIDIuOCAyIDQuMiAyIDIuMiAwIDIuNC0uNyAxLjYtNS40LS40LTMgMC0xMC44IDEtMTcuNCAyLTEzLjggMy4zLTE0LjcgMTAuNi03LjEgOS43IDEwIDEzIDkuMiA4LjUtMi40YTQ0IDQ0IDAgMCAxLTEuOS0yN3EzLjEtOC41IDYuOCA3QTU3IDU3IDAgMCAwIDg4IDI3Mi42YzcuNyA4IDkuNSAxMSAxMi4xIDE5LjEgMi43IDguNCAyLjkgOS45IDEuMiAxMXEtMiAxLjMtMy42LTEuMmMtOS42LTEzLjgtMTIuNC0xNi4xLTI0LTE5LjYtMy4zLTEtOC4zLTMuNC0xMS01LjQtMi45LTItNi0zLTYuOC0yLjYtMi40IDEuNi0uNSA5LjUgNCAxNi42cTcuNSAxMS42IDIxLjMgMTUuNWwxMy4xIDMuN2MzLjUgMSA4LjggMyAxMS43IDQuNiA1LjggMyA3LjMgMy41IDcuMyAybTE0OS02YzIuMi00IDYuMi05LjggOC44LTEzbDEyLjMtMTUuMmE5NSA5NSAwIDAgMCAxMy40LTIyLjVjMi41LTYuNSAzLTkuNSAyLjMtMTUuMi0uNC00LTEuNS04LjEtMi40LTkuNC0xLjMtMS44LTEuOCAwLTIuNCA5LjQtMSAxMy41LTMuNiAxOC42LTE5LjYgMzguNi0xMi43IDE1LjktMTYgMjEuMi0xNyAyOC4zLS40IDMuMi0uNCA2IDAgNmEzMSAzMSAwIDAgMCA0LjctN20xNzIuNC0xLjhjMTIuNS0uMiAxOS40LS45IDIyLjYtMi4yIDUtMi4yIDEyLTguMSAxMi0xMC4yIDAtLjctNC42LTEuMi0xMC4zLTEuMXMtMTQtLjQtMTguNS0xYTMwIDMwIDAgMCAwLTMwIDEyLjhsLTMgNC4yIDQuNi0xLjFhMTc3IDE3NyAwIDAgMSAyMi42LTEuNE0yMzIgMzAxYzAtMy43IDUuNi0xNS42IDEwLTIxLjMgNS44LTcuNyA4LjgtMjguNCA0LjUtMzEtLjYtLjQtMS4yLTItMS4yLTMuMyAwLTQuMSA0LjYtMy4yIDguMyAxLjdhNDMgNDMgMCAwIDEgNy40IDMwYy0uNiA5LjYtLjUgMTAuOSAxLjIgOS41IDcuMi02IDkuMy0yMCA1LTM0LTIuMS02LjgtNC4yLTkuNi0xNS4zLTIwLjhhMTI3IDEyNyAwIDAgMC0yMy40LTE5LjRjLTE5LjctMTEuOC0zMC4yLTI0LjQtMzIuNy0zOS4xLTEuOS0xMS0zLjItMTIuMy01LjItNWE0MyA0MyAwIDAgMCA0LjcgMzEuMiA0OCA0OCAwIDAgMCA2IDkuMmMxLjkgMS4yIDEzIDE2IDE1LjEgMjAuMyAxLjEgMiAzLjMgOS4zIDUgMTYuMWE0NiA0NiAwIDAgMCA0IDEyLjNjMS41IDAgMy0xMi42IDItMTcuNi0uNS0yLjQtMS44LTYuNi0zLTkuNC0xLjctNC0xLjgtNS40LS42LTYuNyAyLTIgNSAxLjUgMTAuNSAxMS43IDMgNS41IDMuNiA4LjYgMy45IDE3LjlhNDUgNDUgMCAwIDEtNSAyNC4xYy01IDEyLjUtNiAxOC42LTQuNCAyNSAxIDMuNiAzLjIgMi43IDMuMi0xLjRtNjEuNi0yLjFjMjEuNS04LjEgMjguNy0xMiAzMS41LTE2LjYgMy42LTYgOS42LTIxLjYgMTAuNi0yNy40LjktNS42IDYuNS0xNC44IDktMTQuOCAzIDAgMy40IDIuMSAxLjUgNy42LTEgMi44LTIuMyAxMy4yLTIuOCAyMy4xLTEgMTkuNS0xLjIgMTkuMiA1LjggNi41IDIuNi00LjggMy40LTguOCA0LjMtMjEuMi41LTguNCAxLjYtMTcuNyAyLjQtMjAuNyAyLjktMTEuMiAxLjctMTEuMi05LjgtLjUtNyA2LjYtMTAgMTAuNy0xNS41IDIxLjgtOC42IDE3LjItMTEuNyAyMC43LTIzLjMgMjYuNi0xNS4yIDcuOC0xOC42IDUuNS03LjktNS4yYTUxIDUxIDAgMCAwIDEzLjItMjUuM2MxLjItNi45LjctNi4yLTUuOCA2LjctMyA2LTguNSAxNC0xMi44IDE4LjYtNy41IDgtMTcuOCAyNi0xNC44IDI2em0tMTIwLjMtMy4yYzAtMS0zLjQtNC4yLTcuNS03YTE4OSAxODkgMCAwIDEtMTMuNy0xMC42Yy0zLjMtMy05LTcuNy0xMi40LTEwLjVxLTEwLjgtOC43LTIuOC04LjggMy41IDAgMi40LTEuM2E5NCA5NCAwIDAgMC0yMC4yLTEwLjJjLS40LjMuMSAyLjkgMS4xIDUuNiAzLjYgMTAuMiAzMCAzNCA0NS44IDQxLjQgNy45IDMuNyA3LjMgMy42IDcuMyAxLjRtMjAtNDAuM2MwLTIuNS02LjUtNi41LTE0LTguNi02LTEuNy0xMS4zLTUuNi0xMS4zLTguNCAwLTUuNiAyMC4yLTguNSAzMC4yLTQuMyA2LjIgMi42IDcuMSAyLjUgNy4xLS41IDAtMS41LTMuNi01LjQtOS05LjctMTMuNC0xMC44LTE1LTEzLjctMTUtMjguNGE4MiA4MiAwIDAgMSAyLjgtMjJxNS0xOC4yLTItN2MtNyAxMS4xLTguMyAyNC4xLTUuNCA1MS4zLjYgNS41LjMgNi4zLTEuOCA2LjMtMS4zIDAtMy4zLTEuNi00LjMtMy40LTEtMi0zLjQtNC42LTUuMy02LTEuOS0xLjMtNi03LjYtOS4yLTE0LTYtMTItOC4xLTE0LTExLjUtMTEuM3EtMi4yIDIuMi0yLS41IDAtMi0xLTIuMmMtLjUgMC0yLjMtLjMtNC0uOC0yLjMtLjYtMy0uMi0zIDIgMCAzIDMuNyA1LjYgNi41IDQuNiAxLS40IDMtLjMgNC43LjEgMi43LjcgMyAxLjYgMyA3LjhhMzYgMzYgMCAwIDAgMTEuMyAyNS4xYzUuMyA1LjIgNS45IDkuMyAxLjMgOS4zYTY0IDY0IDAgMCAxLTI1LTEwLjVjLTkuMy04LjYtOS44LTIuOC0uNyA4LjdhNTUgNTUgMCAwIDAgMzQuMyAyMS41cTIzLjIgNSAyMy4zIDFNMzI3IDI0Mi43YzQuMi0xNC4xIDguOC0yMi4yIDE2LjUtMjguOCA0LTMuMyA3LjItNi43IDcuMi03LjMgMC0uNy0yLTEuMy00LjUtMS4zLTMuNiAwLTUuNiAxLjEtOS40IDUuNHEtMTEuNyAxMy02LjgtNS41YzEuMi00LjYgNC42LTEzIDcuNS0xOC44IDUuMi0xMC40IDgtMjEuNCA1LjYtMjIuOC0uNy0uNC00IDMuMS03LjUgNy45QzMyMiAxOTAgMzE4IDIwMyAzMjAuOSAyMTlhMTQ4IDE0OCAwIDAgMSAxLjcgMjAuNmMwIDYgLjUgMTEgMSAxMXMyLjEtMy42IDMuNC04bS00NS4yLTUuNWMwLTgtMS0xMy4zLTMtMTguNS02LjMtMTYuMy0yLjUtMjYgMTguMi00Ni42YTgxIDgxIDAgMCAwIDIxLjctMjkuNGMuNS0xLjEgMS44LTIgMi44LTIgMS4zIDAgMS44IDEuOCAxLjggNi42IDAgNS4zLTEuNiAxMC03LjQgMjJsLTcuMiAxNS40VjE5OGExMDMgMTAzIDAgMCAwIDQuOCAzMi43Yy43IDIgLjgtMi45LjQtMTIuN2E1OCA1OCAwIDAgMSAyLTI1YzIuOS05IDExLjItMjIuNyAxOC42LTMwLjQgNC4zLTQuNSA4LjItMTEuNyA4LjItMTUuMyAwLTEuMi0xLjMtNC0yLjgtNi4xLTMuMi00LjUtMi42LTcuOSAxLjMtNy45IDMuNSAwIDYtNC42IDUtOS41LS41LTItMS4yLTUuOC0xLjYtOC4xQTU1IDU1IDAgMCAwIDMzMy4yIDg5Yy0yLjktMy01LjUtNS4xLTYtNC43czAgNC42LjggOS4yYzMuMiAxNy4yLTEuNiAzNC4zLTExLjggNDIuNS0zIDIuNC03LjYgOC4xLTEwLjMgMTIuNy00LjMgNy40LTEzIDE4LjMtMjQgMzAuMy0zLjcgNC04LjYgNS04LjYgMS42IDAtMS4yIDEuNi00LjEgMy40LTYuNSAzLjMtNC40IDgtMTUuNyAxMC0yNC40IDEuMi01LjItMS40LTE4LjMtNi0yOS45YTkxIDkxIDAgMCAxLTYuNC00NC4xYy40LTEwLjEuNC0xOC40IDAtMTguNGEyNiAyNiAwIDAgMC00LjQgNi40Yy0yIDMuNS01IDcuOC02LjcgOS42LTQgNC4zLTYuOCAxMS4yLTkgMjEuOS0xLjUgNy4xLTEuNSA5LjIgMCAxMi44IDIuMiA1LjEgMi4zIDguOS40IDEwLTIuMiAxLjQtNC44LTEuNi01LjctNi40YTE0MSAxNDEgMCAwIDAtNS4zLTIzLjFxLTEtLjctMi45IDBjLTQuNyAxLjgtMS4yIDI4LjYgNC42IDM0LjggMy45IDQuMSAzLjQgNi42LTIgOS03IDMuNC04LjkgOC40LTggMjEuMS42IDEwLjQgMy45IDIwLjYgNi4xIDE5LjIuNy0uNCAxLjgtMi42IDIuNS01YTg5IDg5IDAgMCAxIDkuNC0yMmM1LjctOS4zIDguOC0yMi4yIDYuNy0yOC0yLTUuNy0uNi0yMSAyLTIyczMuMy4zIDMuNCA2LjNjMCAzIDEgNy44IDIgMTAuOCAxMSAyOC41IDExIDMyLjUgMSA1OC40LTUuNiAxNC42LTguMyAzMC40LTUuOCAzMy41YTkyIDkyIDAgMCAxIDExLjUgMjguN2M0LjEgMTYgNC4yIDE2LjQgNi4yIDE1LjcgMS4yLS40IDEuNy00IDEuNS0xMS44bTExMi0uOGM0LjUtNS43IDE2LjktMjguMiAxNi45LTMwLjggMC0zLjYgMi4yLTYgNC41LTUuMiAxLjIuNSAyLjEgMiAyLjEgMy4yIDAgMy4zLTMuMiAxNC43LTUuNyAyMC43cS0zLjQgOC4zIDMgNWM3LjItMy44IDE0LjMtMzAuMyAxMy00OC40LTEtMTEuNS0zLjEtMjAuNi01LjgtMjMuNS0yLjEtMi4zLTIuNC0xLjgtNSAxMS4zLTQuNSAyMi04IDMxLjMtMTIuMSAzMS4zLTIuNyAwLTMuMi0yLjgtMS44LTExLjQuNy00LjQgMS0xMy4xLjgtMTkuNS0uNC05LjYtMS0xMi40LTQtMTYuN2E3MyA3MyAwIDAgMS0xMi41LTI5LjZjLTEuMS0xMC41LTMuMi05LTQuMiAzLS43IDguOC0zLjEgMTMuMy01LjcgMTAuNy0uNy0uNy0xLjgtNS42LTIuNi0xMC45YTc4IDc4IDAgMCAwLTMtMTMuOGwtMS44LTQuMy0zLjYgNGMtMiAyLTUuOCA4LjMtOC41IDEzLjhhOTQgOTQgMCAwIDEtNi44IDEyLjNjLTEuNyAyLTEuNyAzLjQtLjUgOC4zLjggMy4zIDEuNSA5IDEuNSAxMi43cy42IDYuNyAxLjMgNi43IDIuMi0zLjMgMy4zLTcuM2w0LjItMTQuN2MyLTcuMyA0LjgtMTAuMiA3LjMtNy43cTEuNCAxLjQgMCA3LjFjLTEgNC44LS44IDcgMS41IDEzLjIgNS41IDE0LjQgNC4yIDMwLjMtMyAzNi44LTEuNCAxLjMtMi42IDMtMi42IDMuNnMtMS4zIDMtMyA1Yy0xLjUgMi4yLTIuMyA0LjUtMS44IDUgMS40IDEuNCAxNi40LTE1IDE5LjctMjEuNCAyLjctNS40IDQtMjAgMi4yLTI2LjItLjYtMS45LS41LTQuMiAwLTUgMi0zLjMgNS4zLS4yIDcgNi42IDEuOSA4IDEgMTguNi0yLjcgMzVhODIgODIgMCAwIDAtMi40IDEzYy4yLjUgMy0xLjQgNi4yLTQuM2EyNCAyNCAwIDAgMSA3LjYtNS4zYzMuNCAwIDMuNCAyLjkgMCA3LjctNi4zIDkuMi04LjMgMTctNy42IDMwIC4yIDQuNSAxIDQuNSA0LjYgME03NC4xIDE4MS43YzMuMS0xMC4zIDctMTggOC42LTE3IC43LjQgMS4zIDEuNiAxLjMgMi42IDAgMy4yIDIuMyAzLjUgMy4xLjUuNi0yLjItMS00LjYtNy4zLTEwLjhhMzUgMzUgMCAwIDAtOC43LTcuMmMtMi4xIDIuMS0yIDM5LjUuMSAzOS41LjMgMCAxLjYtMy40IDIuOS03LjZtODIuOS0yMGE4NyA4NyAwIDAgMC00LjgtMzEuNyAyMDAgMjAwIDAgMCAxLTQuNS0xNC43Yy0uNC0xLjgtMiAuNS01LjYgNy43bC01LjEgMTAuNCAzLjQgNy42YTEwMyAxMDMgMCAwIDEgNy42IDI2YzEuNSA3LjQgNS41IDE0LjMgOC4zIDE0LjMgMSAwIDEuMi02IC43LTE5LjZtMjUtNS42YzMuMy01IDYuNi0xMC45IDcuNC0xM2EyOCAyOCAwIDAgMCAwLTE3LjdjLTEuMi0yLjItMS4yLTMuNCAwLTQuOCAyLjYtMy4yIDYuMi4xIDguNSA3LjlhMzUgMzUgMCAwIDAgNy40IDEzbDUuMyA1Ljh2LTYuNnEwLTExLjEtMTAuNi0yNS40Yy0yLjEtMi45LTQtNi4xLTQtNy4xcy0xLjMtNC0yLjgtNi40cS02LjMtMTAtMTAuOSAyLjlhNDcgNDcgMCAwIDAtMS41IDIwLjZjLjcgMTMuOC0uNiAyMy42LTQuNyAzMy44LTMuNiA5LjMtMS4zIDguMSA2LTNtLTEyLjctMWE0MCA0MCAwIDAgMCAyLjMtMTkuN2MtLjctMTAuMi01LjYtMjcuMy04LjItMjguNy0yLjctMS42LTMgNy4yLS42IDIwLjkgMS40IDggMi41IDE5LjMgMi41IDI1LjRzLjMgMTEgLjUgMTEgMS45LTQgMy41LTltNTgtMi4xYy4zLTEuNi44LTYuNCAxLTEwLjZhMjUgMjUgMCAwIDEgNC4zLTEzLjJjNC41LTYuOCA0LjItMTAuMi0yLjUtMjcuNC00LTEwLjItNS0xMS44LTcuNy0xMS44aC0zbC40IDIxLjNhMjE0IDIxNCAwIDAgMCA0LjIgNDEuNGMwIDQuMSAyLjQgNC4zIDMuMi4zbTcyLjMtMTcuOGE3NSA3NSAwIDAgMC00LjEtNDMuOGMtNi43LTE1LjktMTQtMTIuNy0xMS43IDUgMS44IDEyLjUgMTEuMiA0Ni40IDEyLjggNDUuOC43LS4yIDItMy4zIDMtNyIgc3R5bGU9ImZpbGw6IzAwMCIvPjwvc3ZnPg==' };
const artImages                                                          = {};
function loadArt(m      ) {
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
function emblemCanvas(im                         ) {
  const N = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  if (!im) return c;
  const x = c.getContext('2d', { willReadFrequently: true }) ;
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

const CODE                       = { new: 0, none: 1, bronze: 2, silver: 3, gold: 4 };
const range = (from        , to        ) => Array.from({ length: to - from + 1 }, (_, i) => from + i);








/** A WebGL window on this canvas, or null where WebGL isn't available. */
function createGlass(canvas                   , opts      = {})               {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: !!opts.keep });
  if (!gl) return null;
  const sh = (type        , src        ) => {
    const s = gl.createShader(type) ;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const pr = gl.createProgram() ;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n        ) => gl.getUniformLocation(pr, n);
  const tex = (unit        , filter        ) => {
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
  gl.uniform1fv(U('cb'), [0, ...CATEGORIES.map((c) => c.to)]);
  gl.uniform1fv(U('sb'), [0, ...SECTIONS.map((c) => c.to)]);
  gl.uniform3fv(U('mB'), MEDALS.bronze);
  gl.uniform3fv(U('mS'), MEDALS.silver);
  gl.uniform3fv(U('mG'), MEDALS.gold);
  let coinShown                         ;

  return {
    set(progress, selected) {
      const b = new Uint8Array(256 * 4);
      const put = (i        , m             , picked         , wear = 0) => {
        b[i * 4 + 2] = Math.round(wear * 255);
        b[i * 4] = CODE[m ?? 'new'] * 60;
        b[i * 4 + 1] = picked ? 255 : 0;
      };
      for (let id = 1; id <= TOTAL; id++) put(id - 1, questionMark(progress, id), false, progress.wear[id]);
      CATEGORIES.forEach((c, i) => put(110 + i, lowestMedal(progress, range(c.from, c.to)), false, worst(progress, range(c.from, c.to))));
      const centre = lowestMedal(progress, range(1, TOTAL));
      put(120, centre, false, worst(progress, range(1, TOTAL)));
      SECTIONS.forEach((s, i) => put(128 + i, lowestMedal(progress, range(s.from, s.to)), false, worst(progress, range(s.from, s.to))));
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
      const v = opts.view;
      gl.uniform1f(U('style'), v.style); gl.uniform1f(U('trace'), v.trace); gl.uniform1f(U('zs'), v.zs); gl.uniform2f(U('zoff'), v.zoff[0], v.zoff[1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

/** The window drawn once at this many pixels square, for the share image. */
async function windowImage(progress               , size        )                                    {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const glass = createGlass(c, { keep: true });
  if (!glass) return null;
  const centre = lowestMedal(progress, range(1, TOTAL));
  await loadArt(centre ?? 'new');
  glass.set(progress);
  await new Promise(requestAnimationFrame); // the coin's artwork is uploaded once its image has loaded
  glass.draw(0);
  const out = document.createElement('canvas'); // a plain copy, so the WebGL context can be let go at once
  out.width = out.height = size;
  out.getContext('2d') .drawImage(c, 0, 0);
  c.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
}

