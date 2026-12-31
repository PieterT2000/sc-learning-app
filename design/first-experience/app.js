// A stand-in for the app: its pages and its window.
const el = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const [screenEl, cam, full, over, ring, pop] = ['#screen', '#cam', '#full', '#over', '#ring', '#pop'].map(el);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneFit = () => Math.min(1, innerWidth / 404, Math.max(.72, (innerHeight - 90) / 794));
const setFit = () => el('#phone').style.setProperty('--fit', phoneFit());
addEventListener('resize', setFit); setFit();

/* ---------- one play-through at a time: starting another leaves the old one's waits hanging ---------- */
let play = 0, picked = null, onPage = null;
const inPlay = (start) => { const mine = play; return new Promise((ok) => start((v) => { if (mine === play) ok(v); })); };
const wait = (ms) => inPlay((ok) => setTimeout(ok, ms));
const pick = () => inPlay((ok) => (picked = ok)); // the next [data-pick] tapped
const animate = (ms, frame) => inPlay((ok) => {
  const mine = play, t0 = performance.now();
  const step = (t) => { if (mine !== play) return; const p = still ? 1 : Math.min(1, Math.max(0, (t - t0) / ms)); frame(p); p < 1 ? requestAnimationFrame(step) : ok(); };
  requestAnimationFrame(step);
});
const smooth = (p) => p * p * (3 - 2 * p);

/* ---------- pictures of the window ---------- */
const NONE = Array(107).fill(null), TURN = 2 * Math.PI;
const draw = (() => {
  const cv = document.createElement('canvas');
  const r = makeRenderer(cv, { ...STYLES.find((s) => s.key === 'paleantique'), medals: STYLES.find((s) => s.key === 'pale').medals });
  const made = new Map();
  return (prog, time = 'day', size = 800) => {
    const key = [prog.map((g) => g || '-').join(''), time, size].join();
    if (made.has(key)) return made.get(key);
    if (cv.width !== size) cv.width = cv.height = size;
    r.setState({ prog, sky: skyUniforms(time, 'sun') }); r.draw(3, RAIN.cv);
    const out = document.createElement('canvas'); out.width = out.height = size; out.getContext('2d').drawImage(cv, 0, 0);
    if (made.size > 40) made.delete(made.keys().next().value);
    made.set(key, out);
    return out;
  };
})();
// p = 0 is close on Question 1's pane, 1 is the whole window. Each layer: [picture, opacity], or a function that draws in window widths from its centre.
function view(p, layers, back = '#f8f7f4') {
  const d = Math.min(2, devicePixelRatio || 1), g = cam.getContext('2d');
  if (cam.width !== 390 * d) { cam.width = 390 * d; cam.height = 780 * d; }
  cam.style.display = 'block';
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = back; g.fillRect(0, 0, 390, 780);
  const k0 = 780 / .18, k1 = 330, k = k0 * (k1 / k0) ** p, m = (1 / k - 1 / k0) / (1 / k1 - 1 / k0);
  const a = TURN / 214, x = .388 * Math.sin(a) * (1 - m), y = -.388 * Math.cos(a) * (1 - m); // in window widths, from its centre
  for (const [img, alpha = 1] of layers) {
    g.save(); g.globalAlpha = alpha;
    g.translate(195, 390 - 90 * m); g.rotate(-a * (1 - m)); g.scale(k, k); g.translate(-x, -y);
    if (typeof img === 'function') img(g); else g.drawImage(img, -.5, -.5, 1, 1);
    g.restore();
  }
}
// The app's flash when a pane is earned (WindowScreens.tsx), with the same timing. There the white swells past the pane;
// this close it would cover the bars, so it stays in the glass and glows over its edges.
// `before` and `after` are the window without the pane and with it: where they differ is the glass to light.
function glint(before, after) {
  const n = after.width, x = Math.round(n * .49), y = 0, w = Math.round(n * .05), h = Math.round(n * .22);
  const [a, b] = [before, after].map((c) => c.getContext('2d').getImageData(x, y, w, h).data), shape = document.createElement('canvas');
  shape.width = w; shape.height = h;
  const g2 = shape.getContext('2d'), white = g2.createImageData(w, h);
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    white.data[i] = white.data[i + 1] = white.data[i + 2] = 255; white.data[i + 3] = (d - 12) * 6;
  }
  g2.putImageData(white, 0, 0);
  return (p) => (g) => {
    const up = smooth(p < .4 ? p / .4 : (1 - p) / .6);
    g.globalAlpha = .85 * up; g.shadowColor = 'rgb(255,250,235)'; g.shadowBlur = 70 * up * Math.min(2, devicePixelRatio || 1);
    g.drawImage(shape, x / n - .5, y / n - .5, w / n, h / n);
  };
}
const hideView = () => (cam.style.display = 'none');

/* ---------- the app's pages ---------- */
let S;
const fresh = () => ({ page: 'home', prog: [...NONE], fb: 'full', ans: 'Speak', tips: true, flagged: false, q: 0, pane: 0, cat: null, sync: false, queue: [], result: null, next: 'g' });
const CATEGORIES = THEMES.map(([name, a, z]) => [name === 'Fall' ? 'The Fall' : name, a, z]);
// Name, colour of the name, and what it means, as in the app.
const GRADE = { g: ['Gold', '#8a6900', 'Word perfect'], s: ['Silver', '#56708a', 'Almost there'], b: ['Bronze', '#8a4a20', 'Getting there'], n: ['No grade', '#55524d', 'A key idea is missing'] };
const medal = (g, size) => `<span class="medal medal-${g}" style="width:${size}px;height:${size}px"></span>`;
const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>', restart: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  skip: '<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>', next: '<path d="M5 12h14M12 5l7 7-7 7"/>', more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>', play: '<path d="m6 3 14 9-14 9z" fill="currentColor"/>',
  full: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>',
};
const icon = (name, size = 21) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
// The app's round buttons with a label below (DockButton in HandsFreeMode.tsx).
const dock = (label, picture, attrs, main) => `<button class="dock ${main ? 'main' : ''}" ${attrs}><i>${typeof picture === 'string' && ICONS[picture] ? icon(picture, main ? 30 : 21) : picture}</i>${label}</button>`;
const PARENT = { window: 'home', share: 'window', catechism: 'home', question: 'catechism', categories: 'home', settings: 'home', options: 'settings', sync: 'settings', privacy: 'settings', practise: 'home', other: 'settings', faqs: 'settings', grading: 'settings', history: 'settings', backup: 'settings', mic: 'settings', review: 'home' };
const parent = () => (S.page === 'options' && S.queue.length ? 'practise' : PARENT[S.page]);
const top_ = (title, right = '') => `<div class="top"><button class="icon" aria-label="Back" data-go="${parent()}">‹</button><b>${title}</b>${right}</div>`;
const win = (size, more = '') => `<canvas class="win" data-size="${size}" style="width:${size}px;height:${size}px" ${more}></canvas>`;
const jumpIn = () => { const a = S.prog.findIndex((g) => !g || g === 'n') + 1 || 1; return [a, Math.min(107, a + 5)]; };
const lit = () => S.prog.filter((g) => g && g !== 'n').length;
// Below Gold, some words are marked as missed, and one as wrong.
const chips = (q, g) => `<div class="chips">${QUESTIONS[q - 1][1].split(' ').map((x, i) => { const miss = g !== 'g' && i % { s: 9, b: 5, n: 2 }[g] === 1; return `${miss && i === 1 ? '<span class="bad">then</span>' : ''}<span class="${miss ? 'miss' : ''}">${esc(x)}</span>`; }).join('')}<button class="mark" aria-label="About your graded answer" data-toast="What the colours mean">${icon('info', 16)}</button><button class="mark flag" aria-label="Grade wrong? Flag it to report" data-toast="Flagged to report">${icon('flag', 16)}</button></div>`;
const resultView = (q, g) => `<div class="result">${medal(g, 56)}<div><b style="color:${GRADE[g][1]}">${GRADE[g][0]}</b><span>${GRADE[g][2]}</span></div></div>
  ${S.fb !== 'none' ? chips(q, g) : ''}${S.fb === 'full' ? `<div class="answer"><div class="cap">Correct answer</div>${esc(QUESTIONS[q - 1][1])}</div>` : ''}`;
const radios = (key, list) => `<div class="radios">${list.map(([v, l]) => `<button data-set="${key}:${v}" class="${S[key] === v ? 'on' : ''}" aria-pressed="${S[key] === v}">${l}</button>`).join('')}</div>`;
const rows = (list) => list.map(([page, label]) => `<button class="row" data-go="${page}">${label}<i>›</i></button>`).join('');

const PAGES = {
  home() { const [a, z] = jumpIn(), [range, reason] = S.jump ?? [`${a}–${z}`, `${z - a + 1} new`]; return `<div class="c"><div style="font-size:36px;font-weight:500">Catechesis</div><div class="muted" style="margin-bottom:16px">Learn the Westminster Shorter Catechism</div>
    <button data-go="window" aria-label="Your window" style="border-radius:50%;display:block;margin:auto">${win(280)}</button><div class="muted" style="margin:12px 0 6px">Tap the window to view your progress</div></div>
    <button class="btn main" data-practise="${a}-${z}">Jump in · Q${range} →<small>${reason}</small></button><button class="btn main" data-go="categories">Practise Category →</button>
    <button class="link" style="text-decoration:none;margin-top:22px" data-go="catechism">Catechism Reference</button><button class="link" style="text-decoration:none" data-go="settings">Settings</button>`; },
  window: () => `${top_('Your window', `<button class="icon" aria-label="Play your history" data-play data-toast="The window fills up, day by day">${icon('play')}</button><button class="icon" aria-label="Share your window" data-go="share">${icon('share')}</button><button class="icon" aria-label="Show full screen" data-full data-toast="The window fills the screen">${icon('full')}</button>`)}${win(340, 'data-panes role="img" aria-label="Your window"')}
    <div class="medals">${['g', 's', 'b', 'n'].map((g) => `<button data-m="${g}" data-toast="Chooses all of these, ready to practise">${medal(g, 16)}${S.prog.filter((x) => x === g).length}</button>`).join('')}</div>${S.pane ? `<div class="rise" style="margin-top:14px"><span class="muted">Question ${S.pane}</span><br><b>${esc(QUESTIONS[S.pane - 1][0])}</b></div>` : ''}`,
  share: () => `${top_('Share your window')}<div class="c" style="background:#fff;border:1px solid var(--line);border-radius:18px;padding:18px 0 16px">${win(250)}<div style="font-size:21px;margin-top:10px">Catechesis</div><div class="muted">${lit()} of 107</div></div>
    <div style="display:flex;justify-content:space-around;margin-top:8px"><button class="link" data-toast="Your phone's own share menu opens here">Share</button><button class="link" data-toast="The picture is saved here">Save image</button></div>`,
  // A first tap zooms in, a second opens the question. Two colours take turns, a category each.
  catechism: () => `${top_('Catechism Reference', `<button class="icon" aria-label="Search" data-search data-toast="Search opens here">${icon('search')}</button>`)}
    <div class="grid ${S.q ? 'near rise' : ''}">${QUESTIONS.map(([text], i) => (S.q && Math.abs(i - S.q + 1) > 4 ? '' : `<button data-q="${i + 1}" style="background:hsl(214 52% ${THEMES.findIndex(([, , z]) => i < z) % 2 ? 76 : 94}%)" class="${S.q === i + 1 ? 'on' : ''}">${i + 1}${S.q ? `. ${esc(text)}` : ''}</button>`)).join('')}</div>${S.q ? '<button class="link" data-act="zoomOut">Tap to zoom out</button>' : ''}`,
  question: () => `${top_('Question ' + S.q)}<button class="link small" style="margin:0 auto 12px" data-act="hide" aria-pressed="${!!S.hid}">${S.hid ? 'Show answer' : 'Hide answer'}</button><div class="q">${esc(QUESTIONS[S.q - 1][0])}</div>
    ${S.hid ? '<p class="muted">Tap to reveal</p>' : `<p class="answer" style="font-size:19px;border:0;padding:0">${esc(QUESTIONS[S.q - 1][1])}</p><p class="verses muted">${S.q === 14 ? '<b>1 John 3:4</b><br>Whosoever committeth sin transgresseth also the law: for sin is the transgression of the law.' : 'The app shows the verses behind the answer here.'}</p><button class="link past" style="margin:0;padding:0;color:var(--accent)" data-toast="Your past answers open here">See my answer history</button>`}`,
  categories: () => top_('Categories') + CATEGORIES.map(([name, a, z], i) => `<button class="toc ${S.cat === i ? 'on' : ''}" data-cat="${i}">${name}<u></u><small>Q${a}–${z}</small></button>`).join(''),
  settings: () => `${top_('Settings')}${rows([['faqs', W('faqs')], ['options', 'Learning options'], ['grading', 'How grading works'], ['history', 'Session history'], ['sync', 'Sync across devices'], ['backup', 'Export or import progress'], ['mic', 'Microphone test'], ['privacy', 'Privacy policy']])}<button class="row" data-act="tips" role="switch" aria-checked="${S.tips}">Tips<i>${S.tips ? 'On' : 'Off'}</i></button><button class="row" data-act="feedback">${W('feedback')}<i>›</i></button>`,
  options: () => `${top_('Learning options')}${S.prog[0] ? resultView(1, S.prog[0] === 'n' ? 'g' : S.prog[0]) : ''}
    <div id="feedback"><div class="cap">Feedback</div>${radios('fb', [['full', 'Full'], ['limited', 'Limited'], ['none', 'None']])}<div class="muted">${{ full: 'Grade, graded answer, feedback and full answer', limited: 'Grade and graded answer', none: 'Only see your grade' }[S.fb]}</div></div>
    <button class="row" id="separate" role="switch" aria-checked="${S.sep}" data-set="sep:${S.sep ? '' : 'on'}">Separate visual and auditory feedback<i>${S.sep ? 'On' : 'Off'}</i></button>${S.sep ? `<div class="cap">Auditory</div>${radios('heard', [['full', 'Full'], ['limited', 'Limited'], ['none', 'None']])}` : ''}
    <div id="review"><div class="cap">Feedback review time</div><input type="range" min="0" max="31" value="5" aria-label="Feedback review time"></div>
    <div id="answering"><div class="cap">Answering</div>${radios('ans', ['Speak', 'Speak and edit', 'Type'].map((x) => [x, x]))}</div>
    <div id="listen"><div class="cap">Listening time</div><input type="range" min="1" max="31" value="10" aria-label="Listening time"></div>`,
  sync: () => `${top_('Sync across devices')}${S.sync ? `<p>Sync is on. Enter this code on your other devices, in the app's Settings.</p><div class="code">MOCK-MOCK-MOCK-MOCK</div>`
    : `<p>Keep your window and session history the same on your phone, tablet and computer. There is no account: you get a code to enter on each one.</p><button class="btn main" data-act="sync">Turn on sync</button><p style="margin-top:22px">Already have a code from another device?</p><div class="code" style="opacity:.5">XXXX-XXXX-XXXX-XXXX</div>`}`,
  privacy: () => `${top_('Privacy policy')}<h3>Sent externally</h3><p>The <b>audio</b> of your spoken answer is sent to OpenAI to be turned into text.</p><p>Anything you <b>hear</b> is sent as text to Google Cloud Text-to-Speech to be turned into speech.</p><p>The app does not save any audio.</p><p><b>If you type your answers, no audio is recorded or sent anywhere.</b></p>
    <h3>Kept on device</h3><p>Your progress, session history and settings are stored in your browser, and stay on your device unless you turn on sync.</p>`,
  ...Object.fromEntries(Object.entries({ other: 'Settings', grading: 'How grading works', history: 'Session history', backup: 'Export or import progress', mic: 'Microphone test' }).map(([k, title]) => [k, () => `${top_(title)}<p class="muted">This page is not part of the mockup.</p>`])),
  practise() { const q = S.queue[0]; return `<div class="session"><div class="top" style="font-size:13px;font-weight:400;color:var(--muted)"><b style="font-weight:400">Practise</b>1 / ${S.queue.length}<button class="round" aria-label="Options" data-go="options">${icon('more', 20)}</button></div>
    <div class="muted">Question ${q}</div><div class="q" style="font-size:${S.result ? 20 : 34}px">${esc(QUESTIONS[q - 1][0])}</div>
    ${S.result ? `<div style="margin-top:20px">${resultView(q, S.result)}</div><div class="grow"></div>` : `<div class="grow"></div>${orb}<div class="grow"></div>`}
    <div class="docks bar">${dock('End session', 'x', 'data-go="home"')}${S.result ? dock('Retry', 'restart', 'data-act="retry"') + dock('Next', 'next', 'data-act="next"', true) : dock('Restart', 'restart', 'data-act="retry"') + dock('Submit', 'check', 'data-act="submit"', true) + dock('Skip', 'skip', 'data-act="next"')}</div></div>`; },
  review() { const n = (g) => S.prog.filter((x) => x === g).length; return `<div class="session"><div class="top"><b>Questions 1–6</b></div>${S.flagged ? `<div class="report"><b>Grades to report (1)</b><p class="muted" style="margin:4px 0 0">Question 4 · graded Bronze</p><button class="btn main" data-r="send" data-toast="Report sent. Thank you.">Send report</button></div>` : ''}<div class="grow"></div>
    <div class="c" style="font-size:28px;font-weight:600">Session complete</div><div class="tally">${['g', 's', 'b', 'n'].map((g) => `<span>${medal(g, S.flagged ? 44 : 64)}${n(g)}</span>`).join('')}</div>
    <div class="stats"><span><b>6</b>answered</span><span><b>3:12</b>time</span><button data-r="improved" data-toast="Shows the ones that improved"><b>↑ 2</b>improved</button></div><div class="grow"></div>
    <div class="docks bar">${dock('Exit', 'x', 'data-go="home"')}${dock('Retry silver and below', `${medal('s', 20)}${medal('b', 20)}${medal('n', 20)}`, 'data-r="below" data-toast="Starts those questions again"', true)}${dock('Next', 'next', 'data-r="next" data-toast="Starts questions 7 to 12"')}</div></div>`; },
};
const bars = `<div class="bars" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i style="animation-delay:${-(i * 37 % 70) / 100}s"></i>`).join('')}</div>`;

// The app's listening circle.
const orb = `<div class="orb"><div>${bars}</div></div>`;

function paint(root = document) {
  root.querySelectorAll('canvas.win').forEach((c) => {
    c.width = c.height = c.dataset.size * 2;
    c.getContext('2d').drawImage(draw(S.prog), 0, 0, c.width, c.height);
  });
}
function render() { screenEl.innerHTML = PAGES[S.page](); paint(screenEl); startBar(); }

/* ---------- moving between pages ---------- */
const EASE = 'cubic-bezier(.3,.7,.3,1)';
const windowOf = () => screenEl.querySelector('canvas.win');
// The parts of a page that move by themselves: everything but the window, which glides from page to page.
const parts = (box) => [...box.children].flatMap((c) => (c.matches('canvas.win') ? [] : c.querySelector('canvas.win') ? parts(c) : [c]));
// An element starts out where `from` was, and moves into its own place.
function glide(target, from, ms = 550) {
  if (still || !target || !from) return;
  const to = place(target);
  target.animate([{ transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / to.w})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.45,0,.2,1)' });
}
const slideIn = (els, dx, dy = 0, step = 0) => { if (!still) els.forEach((c, i) => c.animate([{ opacity: 0, transform: `translate(${dx}px, ${dy}px)` }, {}], { duration: 380, delay: i * step, easing: EASE, fill: 'backwards' })); };
// Forward comes in from the right and back from the left, as in the app.
function go(page) {
  const back = parent() === page, from = windowOf() && place(windowOf());
  if (page === 'home') S.queue = [];
  if (page !== S.page) { S.pane = 0; S.cat = null; S.hid = false; if (page !== 'question') S.q = 0; }
  S.page = page; closeSheet(); render(); screenEl.scrollTop = 0;
  slideIn(parts(screenEl), back ? -32 : 32);
  glide(windowOf(), from);
  onPage?.(page);
}
// The listening circle becomes the medal, and the other way round.
function changeOrb() {
  const round = () => screenEl.querySelector('.orb, .result .medal'), from = round() && place(round());
  render(); glide(round(), from);
  slideIn([...screenEl.querySelectorAll('.result > div, .chips, .answer')], 0, 14, 90);
}
// A sheet that rises from the bottom.
const sheet = el('#sheet'), closeSheet = () => sheet.classList.remove('on');
function feedback() {
  sheet.innerHTML = `<div class="grab"></div><div class="top"><b>${W('feedback')}</b><button class="icon" aria-label="Close" data-act="shut">${icon('x', 18)}</button></div><textarea class="box" aria-label="Your feedback" placeholder="${esc(wording('feedback-hint'))}"></textarea><button class="btn main" data-act="send">${W('feedback-send')}</button>`;
  sheet.classList.add('on'); sheet.querySelector('textarea').focus({ preventScroll: true });
}
function startBar() {
  over.querySelector('.start')?.remove();
  if (S.page === 'categories' && S.cat !== null) { const [name, a, z] = CATEGORIES[S.cat]; over.insertAdjacentHTML('afterbegin', `<button class="start" data-practise="${a}-${z}">Start · ${name}</button>`); }
}
// `any` is what a tap anywhere but a button picks.
const setFull = (html, kind = '', any = '') => { full.dataset.any = any; full.className = html ? 'on ' + kind : ''; full.innerHTML = html; paint(full); };
let toastTimer;
const toast = (text) => { el('#toast').textContent = text; el('#toast').style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el('#toast').style.opacity = 0), 2200); };
// Where something in the phone is, in the phone's own pixels.
function place(target) {
  const z = phoneFit(), p = el('#phone').getBoundingClientRect(), r = target.getBoundingClientRect();
  return { x: (r.left - p.left) / z - 7, y: (r.top - p.top) / z - 7, w: r.width / z, h: r.height / z };
}

const ACTS = {
  sync() { S.sync = true; render(); },
  submit() { S.result = S.next; S.prog[S.queue[0] - 1] = S.result; S.next = 'g'; changeOrb(); },
  feedback, shut: closeSheet,
  send() { const box = sheet.querySelector('textarea'); if (!box.value.trim()) return box.focus(); closeSheet(); toast(wording('feedback-thanks')); },
  hide() { S.hid = !S.hid; render(); }, zoomOut() { S.q = 0; render(); },
  retry() { S.result = null; changeOrb(); },
  tips() { S.tips = !S.tips; render(); },
  next() { S.queue.shift(); S.result = null; S.queue.length ? go('practise') : go('home'); },
};
el('#phone').addEventListener('click', (e) => {
  if (sheet.classList.contains('on') && !sheet.contains(e.target)) return closeSheet();
  const b = e.target.closest('button, a, [data-panes]') ?? (full.dataset.any && full.contains(e.target) ? { dataset: { pick: full.dataset.any } } : null); if (!b) return;
  const d = b.dataset;
  if (d.pick) { const f = picked; picked = null; f?.(d.pick); }
  else if (d.go) go(d.go);
  else if (d.act) ACTS[d.act](d);
  else if (d.practise) { const [a, z] = d.practise.split('-').map(Number); S.queue = Array.from({ length: z - a + 1 }, (_, i) => a + i); S.result = null; go('practise'); }
  else if (d.q) { const near = S.q; S.q = +d.q; near ? go('question') : render(); }
  else if (d.cat) { S.cat = S.cat === +d.cat ? null : +d.cat; render(); }
  else if (d.set) { const [k, v] = d.set.split(':'); S[k] = v; render(); }
  else if (d.toast) toast(d.toast);
  else if (d.panes !== undefined) { const r = b.getBoundingClientRect(), a = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY); S.pane = Math.floor(((a + TURN) % TURN) / TURN * 107) + 1; render(); }
});
