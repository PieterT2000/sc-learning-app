// Draws the window live with WebGL. Shared by looks.html and coins.html.
/* ---------------- data, as in the approved Home mockup ---------------- */
const THEMES = [['God', 1, 12], ['Fall', 13, 19], ['Salvation', 20, 31], ['Benefits of Salvation', 32, 38], ['Moral Law', 39, 44], ['Ten Commandments', 45, 81], ['Keeping the law', 82, 88], ['Word and Sacraments', 89, 97], ['Prayer', 98, 107]];
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function progress(level) {
  if (level === 'gold') return Array(107).fill('g');
  if (level === 'alls') return Array(107).fill('s');
  if (level === 'allb') return Array(107).fill('b');
  if (level === 'silver') { const r = rng(11); return Array.from({ length: 107 }, () => { const x = r(); return x < .35 ? 'g' : x < .75 ? 's' : 'b'; }); }
  if (level === 'cat') { const p = progress('some'); for (let i = 0; i < 12; i++) p[i] = i % 3 ? 'g' : 's'; return p; }
  const upto = { new: 0, some: 30, lots: 88 }[level], w = level === 'lots' ? [.55, .25, .12] : [.3, .3, .22], r = rng(7);
  return Array.from({ length: 107 }, (_, i) => { if (i >= upto) return null; const x = r(); return x < w[0] ? 'g' : x < w[0] + w[1] ? 's' : x < w[0] + w[1] + w[2] ? 'b' : 'n'; });
}
const GV = { n: 1, b: 2, s: 3, g: 4 };
function progBytes(prog) {
  const b = new Uint8Array(128 * 4);
  const set = (i, v) => { b[i * 4] = v * 60; b[i * 4 + 3] = 255; };
  prog.forEach((g, i) => set(i, g ? GV[g] : 0));
  const low = (qs) => qs.some((g) => !g || g === 'n') ? 0 : Math.min(...qs.map((g) => GV[g]));
  THEMES.forEach(([, a, z], t) => set(110 + t, low(prog.slice(a - 1, z))));
  set(120, low(prog));
  return b;
}

/* ---------------- sky for each time and weather ---------------- */
// top, bottom, sun colour, sun position, sun strength, cloud cover, cloud light, cloud dark, night
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const TIME = {
  dawn: { top: '#6d8fc4', bot: '#f6c9a2', sun: '#ffd7a8', pos: [-.55, -.35], cl: '#f7dccb', cd: '#9d8fa0', night: 0 },
  day: { top: '#3f86d6', bot: '#bfe0f7', sun: '#fff6dc', pos: [.45, .6], cl: '#ffffff', cd: '#b7c4d2', night: 0 },
  dusk: { top: '#2d3e72', bot: '#f19a63', sun: '#ffb27a', pos: [.55, -.4], cl: '#f3b79a', cd: '#5f5470', night: .25 },
  night: { top: '#060c22', bot: '#1d2f55', sun: '#e8ecff', pos: [.4, .5], cl: '#3d4866', cd: '#151b2c', night: 1 },
};
const WEATHER = { sun: { cover: .12, sunAmt: 1, grey: 0 }, cloud: { cover: .5, sunAmt: .7, grey: 0 }, grey: { cover: .95, sunAmt: .15, grey: .65 }, rain: { cover: 1, sunAmt: .05, grey: .8 } };
function skyUniforms(time, weather) {
  const T = TIME[time], W = WEATHER[weather];
  const greyTop = time === 'night' ? '#13161c' : time === 'dusk' ? '#4a4d57' : '#8d949c', greyBot = time === 'night' ? '#272b33' : time === 'dusk' ? '#8a8580' : '#c9ccd0';
  const mix = (a, b, t) => hex(a).map((v, i) => v + (hex(b)[i] - v) * t);
  return { top: mix(T.top, greyTop, W.grey), bot: mix(T.bot, greyBot, W.grey), sun: hex(T.sun), pos: T.pos, sunAmt: W.sunAmt, cover: W.cover,
    cl: mix(T.cl, time === 'night' ? '#2b2f38' : '#d9dbde', W.grey * .7), cd: mix(T.cd, time === 'night' ? '#0e1014' : '#7d838b', W.grey), night: T.night, rain: weather === 'rain' ? 1 : 0 };
}

/* ---------------- the five looks ---------------- */
// lead: colour of the lead. oxide: the pale crust old lead grows. lw: lead width. age: how old the glass looks.
// mottle: how uneven the glass is. sat: how rich the coloured glass is. kind 0 = rendered, 1 = painted, 2 = illustrated.
// hue 0-360, saturation and lightness 0-100, to red, green, blue 0-1
function hsl(h, s, l) { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }

const STYLES = [
  { key: 'antique', name: 'A · Antique', why: 'Close to a photograph. Grey lead with a pale crust of age, solder blobs at every joint, and centuries-old glass: wavy, hazy in patches, pitted, dirty in the corners, the odd crack. Gold shines and catches a passing gleam.',
    kind: 0, lead: '#4a4c50', oxide: '#a3a49c', lw: .0095, age: 1, mottle: 1, sat: 1, clear: '#f2f4ec', paint: .5, wavy: 1 },
  { key: 'jewel', name: 'B · Jewel', why: 'After Notre-Dame: thick, near-black lead so the old glass glows like jewels, each piece painted darker at its edges. Richest colour, most drama.',
    kind: 0, lead: '#1e1f22', oxide: '#55575a', lw: .015, age: .8, mottle: 1.4, sat: 1.3, clear: '#e6ecee', paint: 1, wavy: .7 },
  { key: 'pale', name: 'C · Pale', why: 'Calmer: silvery lead, thinner lines, glass clouded with the white haze old glass gets. Softer medal colours; the sky does more of the work.',
    kind: 0, lead: '#7d8086', oxide: '#c9cbc6', lw: .007, age: 1.25, mottle: .6, sat: 1, clear: '#f7f8f4', paint: .25, wavy: .55,
    medals: { b: hsl(18, 33, 44), s: hsl(199, 13, 64), g: hsl(46, 37, 47) } },
  { key: 'painted', name: 'D · Painted', why: 'As if painted by hand: brush marks in the glass, lead of uneven width, a warmer light. A picture-book feel that still reads as old glass.',
    kind: 1, lead: '#2f2a28', oxide: '#77716a', lw: .012, age: .8, mottle: .9, sat: 1.1, clear: '#f2f0e2', paint: .6, wavy: .8 },
  { key: 'flat', name: 'E · Illustrated', why: 'Clean drawn shapes and flat colour, like a well-made app icon. Sharpest at small sizes and in the share image; least like real glass.',
    kind: 2, lead: '#2b3140', oxide: '#2b3140', lw: .009, age: .3, mottle: 0, sat: 1, clear: '#fbf8ee', paint: 0, wavy: 0 },
  { key: 'paleantique', name: 'F · Pale antique', why: 'A made paler: light silvery lead with a chalky crust, the same wavy, hazy, pitted old glass, and medal colours a step softer. Old, but light and calm.',
    kind: 0, lead: '#8b8e93', oxide: '#cfd0ca', lw: .0085, age: 1.1, mottle: .95, sat: .82, clear: '#f8f9f5', paint: .3, wavy: 1 },
];

/* ---------------- shaders ---------------- */
const VS = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const FS = `
precision highp float;
varying vec2 vUv;
uniform vec2 res; uniform float t, zoom;
uniform sampler2D prog, drops, emblem;
uniform vec3 skyTop, skyBot, sunCol, cloudL, cloudD; uniform vec2 sunPos; uniform float sunAmt, cover, night, rain;
uniform vec3 leadC, oxideC, clearC; uniform float lw, age, mottle, sat, paint, wavy; uniform int kind;
uniform float cb[10];
uniform vec3 mB, mS, mG;

const float TAU = 6.2831853;
const float FI = .94, RI0 = .585, RI1 = .612, BOSS = .175;
const vec2 LD2 = vec2(-.55, .83);

float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float h11(float x){ return fract(sin(x*127.1)*43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= .5; } return v; }
float grade(float i){ return floor(texture2D(prog, vec2((i+.5)/128., .5)).r*255./60. + .5); }

vec3 medal(float g){
  // old pot-metal colours: no grade, bronze (a brownish ruby), silver (grey-blue), gold (silver-stain amber)
  vec3 c = g < 1.5 ? vec3(.27,.26,.30) : g < 2.5 ? mB : g < 3.5 ? mS : mG;
  float l = dot(c, vec3(.299,.587,.114));
  return clamp(mix(vec3(l), c, sat), 0., 1.);
}

vec3 sky(vec2 q){
  vec3 c = mix(skyBot, skyTop, smoothstep(-1., 1.1, q.y));
  float sd = length(q - sunPos);
  c += sunCol*sunAmt*(exp(-sd*sd*3.)*.45 + exp(-sd*sd*60.)*.9) * (1. - night*.6);
  if (night > .5) {
    c += vec3(.9,.92,1.)*smoothstep(.12, .1, sd)*.9*sunAmt;
    vec2 g = q*40.; float s = h21(floor(g)); vec2 f = fract(g)-.5;
    c += step(.985, s)*smoothstep(.12, 0., length(f))*(1.-cover)*.9;
  }
  vec2 cq = q*vec2(1.1, 2.4) + vec2(t*.012, 0.);
  float cl = fbm(cq*1.7);
  float cv = smoothstep(.62 - cover*.42, .80 - cover*.42, cl);
  float shade = smoothstep(.35, .85, fbm(cq*1.7 + vec2(.0, .22)));
  c = mix(c, mix(cloudL, cloudD, shade), cv*min(1., .55 + cover));
  return c;
}

// What a point is: broad lead (metal = 1) or glass with its nearest thin lead, solder joint and piece id.
struct Hit { float metal; float lead; float blob; float id; float g; float x; float ring; };
Hit geo(vec2 p){
  Hit h; h.metal = 0.; h.lead = 1.; h.blob = 1.; h.id = -1.; h.g = 0.; h.x = 0.; h.ring = 0.;
  float r = length(p), a = atan(p.x, p.y); if (a < 0.) a += TAU;
  float s = TAU/107., f = a/s;
  if (r > FI) { h.metal = 1.; h.ring = 0.; h.x = (r-FI)/(1.-FI); return h; }
  if (r > RI0 && r < RI1) { h.metal = 1.; h.ring = 1.; h.x = (r-RI0)/(RI1-RI0); return h; }
  if (r >= RI1) {
    float idx = floor(f); h.id = idx; h.g = grade(idx);
    float fr = fract(f), dA = min(fr, 1.-fr)*s*r;
    h.lead = min(dA, min(r-RI1, FI-r)*1.6);
    h.blob = min(length(vec2(dA, FI-r)), length(vec2(dA, r-RI1)));
    return h;
  }
  if (r >= BOSS) {
    float ci = 0., lo = 0., hi = 107.;
    for (int i = 0; i < 9; i++) { if (f >= cb[i] && f < cb[i+1]) { ci = float(i); lo = cb[i]; hi = cb[i+1]; } }
    float dB = min(f-lo, hi-f)*s*r;
    h.id = 110. + ci; h.g = grade(110. + ci);
    float mid = .4, dArc = abs(r - mid);
    float st = r > mid ? 3. : 6.;
    float k = (f - lo)/st; float dc = min(fract(k), 1.-fract(k))*st*s*r;
    if (hi - lo < st*1.5) dc = 1.;
    h.lead = min(min(min(dArc, dc), dB), min(r-BOSS, RI0-r)*1.6);   // spokes are ordinary lead lines
    h.blob = min(length(vec2(dc, dArc)), length(vec2(dc, r > mid ? RI0-r : r-BOSS)));
    h.blob = min(h.blob, length(vec2(dB, dArc)));
    h.id += floor(k)*.013 + (r > mid ? .5 : 0.);
    return h;
  }
  // the centre is clear glass until every question has a medal, then a coin
  h.id = 120.; h.g = grade(120.); if (h.g < 1.5) h.g = 0.;
  h.lead = (BOSS - r)*1.6;
  return h;
}

// Old lead: dull grey, a pale crust in patches, dark where it meets the glass
vec3 leadMat(vec3 n, vec2 p, float edge){
  vec3 L = normalize(vec3(LD2*.75, .65));
  vec3 base = leadC;
  if (kind == 2) return base*(.9 + .3*step(.6, dot(n, L)));
  float ox = smoothstep(.5, .85, fbm(p*38.));
  base = mix(base, oxideC, ox*.4*min(age, 1.2));
  base *= .82 + .3*fbm(p*95. + 3.);
  if (kind == 1) base *= .88 + .24*noise(vec2(atan(p.x, p.y)*60., length(p)*30.));
  float dif = dot(n, L);
  float spec = pow(max(0., dot(reflect(-L, n), vec3(0,0,1))), 10.)*.2*(1. - ox*.7);
  vec3 c = base*(.42 + .7*max(dif, 0.)) + spec;
  c *= mix(.5, 1., smoothstep(0., .2, edge));
  return c*(1. - .4*night);
}

vec3 broadLead(Hit h, vec2 p){
  float r = length(p);
  vec2 radial = p/max(r, 1e-4), tang = vec2(radial.y, -radial.x);
  float x = h.x; vec2 across; float dprof;
  if (h.ring < 3.) {
    across = radial;
    float e = .01, pr = smoothstep(0., .3, x)*smoothstep(1., .7, x);
    dprof = (smoothstep(0., .3, x+e)*smoothstep(1., .7, x+e) - pr)/e;
    if (h.ring == 0.) dprof += .25*sin(x*TAU*2.);  // the wide outer came has a raised heart
  } else {
    across = tang*sign(dot(p, tang) + 1e-5);
    float c = 2.*x - 1.; dprof = -c*2.;
  }
  // small dents from being worked by hand
  vec2 dent = (vec2(noise(p*70.), noise(p*70. + 9.)) - .5)*.35;
  vec3 n = normalize(vec3(-across*dprof*.5 + dent, 1.));
  return leadMat(n, p, min(x, 1.-x)*2.);
}

// The centre: a coin with no rim, its emblem struck in low relief
vec3 boss(vec2 p, float g){
  float rr = length(p)/BOSS;
  // the metal takes the hue of its medal glass, brightened to read as polished metal
  vec3 mc = g < 2.5 ? mB : g < 3.5 ? mS : mG;
  vec3 tint = g < 1.5 ? vec3(.6,.61,.63) : mc/max(max(mc.r, mc.g), mc.b)*(g < 2.5 ? .85 : g < 3.5 ? .93 : 1.);
  float shine = g < 1.5 ? .35 : 1.;
  vec2 rad = p/max(length(p), 1e-5), tng = vec2(rad.y, -rad.x);
  float ang = atan(p.x, p.y);
  vec3 n = normalize(vec3(p/BOSS*.18, 1.));   // the coin is very slightly domed
  float groove = 0., lip = 0.;
  if (rr > .955) {
    n = normalize(vec3(rad*1.4, 1.));                                    // the rounded edge of the coin, no rim
  } else {
    // the emblem, struck in low relief across the face
    vec2 q = p/(BOSS*.955), uv = .5 + q*.5;
    float e = .0035;
    vec2 gr = vec2(texture2D(emblem, uv + vec2(e, 0.)).a - texture2D(emblem, uv - vec2(e, 0.)).a,
                   texture2D(emblem, uv + vec2(0., e)).a - texture2D(emblem, uv - vec2(0., e)).a);
    float m = texture2D(emblem, uv).a;
    n = normalize(vec3(-gr*2.4 + p/BOSS*.18, 1.));
    n = normalize(n + vec3((noise(uv*220.) - .5)*.12*m, (noise(uv*220. + 3.) - .5)*.12*m, 0.));
    groove = clamp(dot(gr, LD2), 0., 1.)*.55;                           // shadow on the far side of the relief
    lip = clamp(dot(gr, -LD2), 0., 1.)*1.2;
  }
  // wear and fine scratches
  n = normalize(n + vec3((vec2(noise(p*160.), noise(p*160. + 4.)) - .5)*.06*(kind == 2 ? 0. : 1.), 0.));
  vec3 V = vec3(0., 0., 1.), rf = reflect(-V, n);
  vec3 L = normalize(vec3(LD2*.75, .65));
  vec3 room = vec3(.13, .11, .09)*(1. - .5*night);
  vec3 env = mix(room, mix(skyBot, skyTop, .6)*(1. - .55*night) + .08, smoothstep(-.4, .7, rf.y));
  float envL = dot(env, vec3(.3, .55, .15));
  vec3 col = tint*(.18 + 1.05*envL);
  float sp = pow(max(0., dot(rf, L)), 28.)*1.3*shine + pow(max(0., dot(rf, L)), 6.)*.25*shine;
  col += mix(tint, vec3(1.), .4)*sp*(1. - .6*night);
  col *= 1. - groove*.62;
  col += tint*lip*.18*(1. - groove);
  if (g > 3.5) {
    float d = dot(p, normalize(vec2(1., 1.))), pos = mod(t, 7.)/7.*4. - 2.;
    col += vec3(1., .9, .62)*exp(-pow((d - pos)*7., 2.))*.5*(1. - groove*.6);
  }
  if (kind == 2) col = floor(col*5. + .5)/5.;
  if (rr > .985) col *= .5;
  return col;
}

void main(){
  vec2 p = (vUv*2. - 1.)/zoom;
  float px = 2./res.x/zoom;
  float r = length(p);
  if (r > 1.) { gl_FragColor = vec4(0.); return; }
  vec2 gp = p;
  if (kind == 1) gp += (vec2(noise(p*9.), noise(p*9.+5.)) - .5)*.012;
  Hit h = geo(gp);
  vec3 col;
  vec4 dr = texture2D(drops, vUv);
  vec2 dn = dr.rg*2. - 1.;
  float dropA = dr.a*rain;

  if (r < BOSS && h.g > 1.5) {
    col = boss(gp, h.g);
  } else if (h.metal > .5) {
    col = broadLead(h, gp);
  } else {
    float seed = h11(h.id*1.37 + 3.), seed2 = h11(h.id*3.71 + 1.), seed3 = h11(h.id*.91 + 7.);
    // old glass is wavy: cylinder and crown glass bend what is behind them
    vec2 wob = (vec2(fbm(gp*3.5 + seed*9.), fbm(gp*3.5 + seed*9. + 4.)) - .5)*.09*wavy;
    wob += (vec2(noise(gp*14. + seed*5.), noise(gp*14. + seed*5. + 2.)) - .5)*.02*wavy;
    vec2 sp = gp + wob - dn*.16*dropA;
    vec3 s = sky(sp);
    float lum = dot(s, vec3(.299,.587,.114));
    float m = fbm(gp*9. + seed*13.);
    float streak = noise(vec2(dot(gp, vec2(.8,.6))*4. + seed*20., dot(gp, vec2(-.6,.8))*60.));
    if (h.g < .5) {
      // clear glass that has aged
      vec3 tint = vec3(1.);
      col = s*clearC*tint*(.9 + .08*seed);
      col = mix(col, vec3(lum)*tint*1.02, .2*min(age, 1.2));   // old glass dulls the colour of the sky
      if (kind < 2) {
        col *= .94 + .12*(streak - .5)*mottle + .1*(m - .5)*mottle;
        vec2 bq = gp*55. + seed*3.;
        float bub = smoothstep(.06, .0, length(fract(bq) - .5) - .03)*step(.9, h21(floor(bq)));
        col += bub*.1*mottle;
      }
      col = mix(col, vec3(lum)*.4, night*.25);
    } else {
      vec3 g = medal(h.g);
      if (kind < 2) g *= .88 + .24*seed;
      float dens = kind < 2 ? .7 + .7*m*mottle + .2*(streak - .5)*mottle : 1.;
      vec3 tr = pow(g, vec3(dens*1.15));
      float light = .4 + 1.05*lum + .3*sunAmt*(1.-night);
      light = mix(light, .5 + .8*lum, night);
      col = tr*light;
      if (h.g > 3.5 && kind < 2) col += vec3(.16,.1,0.)*smoothstep(.55,.9,m);
      if (h.g > 2.5 && h.g < 3.5 && kind < 2) col *= .92 + .12*noise(gp*120.);
      col = mix(col, s*g, .1*(1.-mottle*.5));
    }
    if (kind == 0) col += vec3(1.)*smoothstep(.74, .92, fbm(gp*16. + seed*7.))*.06*mottle*(1. - night*.7);
    // painted shading along the edges of each piece
    if (kind < 2) col *= mix(1. - .55*paint, 1., smoothstep(.0, .028 + .02*paint, h.lead));
    if (kind < 2 && age > 0.) {
      // weathering: a white haze in patches, pits in the surface, dirt in the corners, the odd crack
      float haze = smoothstep(.55, .9, fbm(gp*5. + seed*3.))*.18*age*(h.g > 3.5 ? .45 : 1.);
      col = mix(col, vec3(.8,.8,.76)*(.35 + .65*lum)*(1. - .6*night), haze);
      // pits and specks: rare, each at a random spot in its cell and of a random size
      vec2 pq = gp*110. + seed*9., pc = floor(pq);
      vec2 off = vec2(h21(pc + 3.1), h21(pc + 7.7))*.6 + .2;
      float pit = step(.988, h21(pc))*smoothstep(.12 + .2*h21(pc + 1.3), .04, length(fract(pq) - off));
      col = mix(col, col*.62, pit*min(age, 1.));
      // dirt only in some corners against the lead, not all the way round
      float grime = (1. - smoothstep(0., .035, h.lead))*smoothstep(.55, .8, fbm(gp*9. + seed*5.));
      col *= mix(vec3(1.), vec3(.78,.7,.58), grime*.45*min(age, 1.2));
      col *= mix(vec3(1.), vec3(.95,.93,.87), .25*min(age, 1.2));
      if (seed2 > .93 && h.g < 3.5) {   // gold never cracks
        float ck = abs(noise(gp*22. + seed*40.) - .5);
        col *= mix(.25, 1., smoothstep(.0, .006, ck));
        col += vec3(.12)*smoothstep(.009, .006, ck)*step(.006, ck);
      }
    }
    if (h.g > 2.5 && h.g < 3.5 && kind < 2) {
      // silver has a metallic sheen: fine brushed streaks across each pane, and a broad cool highlight that drifts slowly round the window
      float rr = length(gp), an = atan(gp.x, gp.y);
      float brush = fbm(vec2(an*60. + seed*13., rr*4.));
      float la = .9 + .5*sin(t*.25);
      float hl = pow(max(0., dot(gp/max(rr, .001), vec2(sin(la), cos(la)))), 5.);
      float lumS = dot(col, vec3(.299,.587,.114));
      col = mix(col, vec3(lumS), .25);
      col *= .9 + .22*brush;
      col += vec3(.86,.92,1.)*(hl*.32 + smoothstep(.62, .8, brush)*hl*.25)*(1. - .5*night);
    }
    if (h.g > 3.5) {
      // gold shines, a gleam runs over it every now and then, and it sparkles very faintly
      col *= 1.08;
      col += vec3(1., .86, .5)*smoothstep(.55, .95, fbm(gp*7. + seed*2.))*.1;
      float d = dot(gp, normalize(vec2(1., 1.)));
      float pos = mod(t, 7.)/7.*4. - 2.;
      float gleam = exp(-pow((d - pos)*7., 2.)) + .35*exp(-pow((d - pos + .12)*14., 2.));
      col += vec3(1., .9, .62)*gleam*.42*(1. - .5*night);
      vec2 sq = gp*90.; vec2 sc = floor(sq);
      float sh = h21(sc + 7.);
      float tw = pow(max(0., sin(t*1.7 + sh*60.)), 24.);
      col += vec3(1., .96, .85)*step(.985, sh)*tw*smoothstep(.35, .0, length(fract(sq) - .5))*.35;
    }
    if (kind == 1) {
      float br = noise(vec2(atan(gp.x, gp.y)*26., length(gp)*5.) + seed*4.);
      col *= .9 + .2*br;
      col = floor(col*10. + .5)/10.*.6 + col*.4;
    }
    if (kind == 2) {
      float rr = length(gp);
      float zone = rr > RI1 ? (rr - RI1)/(FI - RI1) : (rr - BOSS)/(RI0 - BOSS);
      col *= .9 + .16*step(.5, zone);
      col = max(col, vec3(.07, .08, .12));
    }
    if (dropA > .01) {
      vec3 n = normalize(vec3(dn, .35));
      float rim = smoothstep(.5, 1., length(dn));
      float hl = pow(max(0., dot(n, normalize(vec3(-.45, .6, .65)))), 40.);
      if (kind == 2) { rim = step(.75, length(dn))*.6; hl = step(.92, dot(n, normalize(vec3(-.45, .6, .65)))); }
      col = mix(col, col*.45, rim*dropA*.8) + hl*dropA*(.8 - night*.4);
    }
    // the broad lead stands proud and shades the glass a little
    if (geo(gp + normalize(LD2)*.008).metal > .5) col *= .82;
    float sheen = smoothstep(.0, 1., 1. - abs(dot(gp, normalize(vec2(1., -1.))) + .25)*1.4);
    col += vec3(1., .95, .88)*sheen*(kind == 2 ? .03 : .04)*(1. + night*.6);
    // the thin lead between pieces, and solder where leads meet
    float lwid = lw*(kind == 1 ? (.75 + .6*noise(gp*30.)) : 1.);
    float bw = lwid*1.85;
    if (kind < 2 && h.blob < bw + px) {
      float x = clamp(h.blob/bw, 0., 1.);
      vec3 sc = leadMat(vec3(0., 0., 1.), gp + 5., 1.)*1.18*(.65 + .55*(1. - x*x)) + .12*pow(1. - x, 8.);
      col = mix(sc, col, smoothstep(bw - px*.6, bw + px*.6, h.blob));
    } else if (h.lead < lwid + px) {
      float x = clamp(h.lead/lwid, 0., 1.);
      vec3 lc = kind == 2 ? mix(leadC, vec3(.55, .5, .45), night*.6) : leadMat(vec3(0., 0., 1.), gp, 1. - x)*(.7 + .45*(1. - x*x));
      col = mix(lc, col, smoothstep(lwid - px*.6, lwid + px*.6, h.lead));
    }
  }
  col *= mix(.6, 1., smoothstep(1., .985, r));
  float alpha = smoothstep(1., 1. - px*1.5, r);
  gl_FragColor = vec4(col*alpha, alpha);
}`;

/* ---------------- rain: drops that sit, join, run and leave trails ---------------- */
const RAIN = (() => {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const cx = cv.getContext('2d');
  // a drop drawn as a little dome: red and green hold the slope, alpha its edge
  const spr = document.createElement('canvas'); spr.width = spr.height = 64;
  const sx = spr.getContext('2d'), img = sx.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const nx = (x - 31.5) / 31.5, ny = (y - 31.5) / 31.5, d = nx * nx + ny * ny, i = (y * 64 + x) * 4;
    if (d > 1) continue;
    img.data[i] = (nx * .5 + .5) * 255; img.data[i + 1] = (-ny * .5 + .5) * 255; img.data[i + 2] = 255;
    img.data[i + 3] = Math.min(1, (1 - d) * 6) * 255;
  }
  sx.putImageData(img, 0, 0);
  let small = [], big = [], last = 0;
  const R = Math.random;
  function addBig() { big.push({ x: R() * N, y: R() * N * .9, r: 4 + R() * 7, v: 0, still: 30 + R() * 200, wob: R() * 6 }); }
  function step(dt) {
    for (let i = 0; i < 8; i++) if (small.length < 2600) small.push({ x: R() * N, y: R() * N, r: 1.2 + R() * R() * 4.5 });
    if (R() < .25 && big.length < 70) addBig();
    for (const d of big) {
      if (d.still > 0) { d.still -= dt * 60; if (d.r > 9) d.still -= dt * 120; continue; }
      d.v = Math.min(d.v + dt * (d.r * 9), 40 + d.r * 14);
      d.y += d.v * dt; d.x += Math.sin(d.y * .05 + d.wob) * .35;
      if (R() < .25) { small.push({ x: d.x + (R() - .5) * d.r * .4, y: d.y - d.r * 1.2, r: d.r * (.18 + R() * .2) }); d.r *= .995; }
      if (R() < .01) d.v *= .3;
    }
    // a moving drop swallows the small drops it touches
    for (const d of big) if (d.still <= 0) small = small.filter((s) => { const dx = s.x - d.x, dy = s.y - d.y; if (dx * dx + dy * dy < (d.r + s.r) * (d.r + s.r) * .8) { d.r = Math.min(16, Math.sqrt(d.r * d.r + s.r * s.r * .6)); return false; } return true; });
    // big drops that touch join
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
      const a = big[i], b = big[j]; if (!a || !b) continue;
      const dx = a.x - b.x, dy = a.y - b.y;
      if (dx * dx + dy * dy < (a.r + b.r) * (a.r + b.r) * .5) { const k = a.r > b.r ? a : b, o = k === a ? b : a; k.r = Math.min(16, Math.sqrt(k.r * k.r + o.r * o.r)); k.still = Math.min(k.still, 0); o.r = 0; }
    }
    big = big.filter((d) => d.r > 0 && d.y < N + 30);
    cx.clearRect(0, 0, N, N);
    for (const s of small) cx.drawImage(spr, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    for (const d of big) { const st = d.still > 0 ? 1 : 1 + Math.min(.5, d.v / 180); cx.drawImage(spr, d.x - d.r, d.y - d.r * st, d.r * 2, d.r * 2 * st); }
  }
  for (let i = 0; i < 60; i++) addBig();
  for (let i = 0; i < 1800; i++) small.push({ x: R() * N, y: R() * N, r: 1.2 + R() * R() * 4.5 });
  return { cv, step };
})();

/* ---------------- one renderer per canvas ---------------- */
// Coin artwork (sources and licences in art/README.md): bronze an open Bible, silver a dove, gold the burning bush
const ART = ART_SVG;   // art/art.js
const ARTIMG = {};
const artReady = Promise.all(Object.entries(ART).map(([g, src]) => new Promise((res) => {
  const im = new Image(); im.onload = () => { ARTIMG[g] = im; res(); }; im.onerror = res; im.src = src;
})));
// Dark parts of the drawing become the raised metal. 1024 square so the coin stays sharp when large.
function emblemCanvas(g, art) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), im = (art || ARTIMG)[g];
  if (!im) return c;
  const w = im.naturalWidth || N, h = im.naturalHeight || N, s = N * .66 / Math.max(w, h);   // room round the symbol inside the coin
  x.drawImage(im, (N - w * s) / 2, (N - h * s) / 2, w * s, h * s);
  const d = x.getImageData(0, 0, N, N), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const l = (a[i] + a[i + 1] + a[i + 2]) / 765; a[i + 3] = a[i + 3] * (1 - l); a[i] = a[i + 1] = a[i + 2] = 0; }
  x.putImageData(d, 0, 0);
  return c;
}
// The medal glass colours (red, green, blue, 0 to 1), unless a style sets its own.
const MEDALS = { b: [.52, .22, .10], s: [.70, .77, .84], g: [.97, .70, .17] };

function makeRenderer(canvas, style, opts = {}) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n) => gl.getUniformLocation(pr, n);
  const tex = (unit, nearest) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    const f = nearest ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tProg = tex(0, true), tDrops = tex(1, false), tEm = tex(2, false);
  gl.uniform1i(U('prog'), 0); gl.uniform1i(U('drops'), 1); gl.uniform1i(U('emblem'), 2);
  gl.uniform1fv(U('cb'), [0, 12, 19, 31, 38, 44, 81, 88, 97, 107]);
  gl.uniform1f(U('zoom'), opts.zoom || 1);
  const S = style;
  gl.uniform3fv(U('oxideC'), hex(S.oxide)); gl.uniform3fv(U('leadC'), hex(S.lead)); gl.uniform3fv(U('clearC'), hex(S.clear));
  gl.uniform1f(U('lw'), S.lw); gl.uniform1f(U('age'), S.age); gl.uniform1f(U('mottle'), S.mottle); gl.uniform1f(U('sat'), S.sat); gl.uniform1f(U('paint'), S.paint); gl.uniform1f(U('wavy'), S.wavy); gl.uniform1i(U('kind'), S.kind);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  let lastEm = -1;
  const setMedals = (m) => { gl.uniform3fv(U('mB'), m.b); gl.uniform3fv(U('mS'), m.s); gl.uniform3fv(U('mG'), m.g); };
  setMedals(S.medals || MEDALS);
  return {
    canvas, setMedals,
    setState(st) {
      const b = progBytes(st.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tProg);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      const hub = b[120 * 4] / 60;
      if (hub !== lastEm) { lastEm = hub; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tEm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, emblemCanvas(hub, opts.art)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); }
      const k = st.sky;
      gl.uniform3fv(U('skyTop'), k.top); gl.uniform3fv(U('skyBot'), k.bot); gl.uniform3fv(U('sunCol'), k.sun); gl.uniform2fv(U('sunPos'), k.pos);
      gl.uniform1f(U('sunAmt'), k.sunAmt); gl.uniform1f(U('cover'), k.cover); gl.uniform3fv(U('cloudL'), k.cl); gl.uniform3fv(U('cloudD'), k.cd);
      gl.uniform1f(U('night'), k.night); gl.uniform1f(U('rain'), k.rain);
    },
    draw(time, rainCanvas) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U('res'), canvas.width, canvas.height); gl.uniform1f(U('t'), time);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tDrops);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, rainCanvas);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

