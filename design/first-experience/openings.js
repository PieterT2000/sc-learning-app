// The first part of the experience. Each opening ends with Question 1 answered and its pane lit, or with a window brought from another device.
const BIG = 2400, PAPER = '#f8f7f4';
const haveLink = () => `<button class="link" data-pick="have">${W('have-window')}</button>`;
const DUSK = 'rgba(28,46,74,.56)'; // the app's blue, over the window at night
const veil = (css) => (full.style.background = css);
const Q1 = QUESTIONS[0][0], A1 = QUESTIONS[0][1].split(' ');

// Goes from one step to the next: what is above moves up and away, what is below moves down, then the new step comes in.
// The question stays where it is.
const stays = (e) => e.matches('[data-keep]');
async function away(all) {
  const old = [...full.children].filter((e) => all || !stays(e)), keep = full.querySelector('[data-keep]'), middle = keep && !all ? 0 : 390;
  if (still || !old.length) return;
  old.forEach((e) => e.animate([{}, { opacity: 0, transform: `translateY(${place(e).y < middle ? -40 : 40}px)` }], { duration: all ? 520 : 260, easing: 'ease-in', fill: 'forwards' }));
  await wait(all ? 500 : 250);
}
async function swap(html, kind, any) {
  const kept = !!full.querySelector('[data-keep]');
  await away(); setFull(html, kind, any);
  slideIn([...full.children].filter((e) => !e.matches('.grow') && !(kept && stays(e))), 0, 22, 55);
}
// Question 1, large. It stays in the same place while they have a go at it.
const bigQ = () => `<div data-keep class="bigq">${Q1}</div>`;

const OPENINGS = {
  glass: {
    name: 'A. The dark glass', words: ['begin'],
    about: 'The one you liked. It opens in the dark, too close to the glass to tell what it is. A tap anywhere begins.',
    async enter() {
      const night = draw(NONE, 'night', BIG), dawn = draw(NONE, 'dawn', BIG);
      view(0, [[night]]);
      setFull(`<div class="grow"></div><button class="link" data-pick="begin">${W('begin')}</button>${haveLink()}`, 'white', 'begin');
      veil('radial-gradient(ellipse 36% 50% at 50% 45%, rgba(255,214,140,.25), rgba(5,8,20,.62))');
      if (await pick() === 'have') return 'have';
      setFull(''); veil('');
      await animate(1400, (p) => view(0, [[night], [dawn, p]]));
    },
  },
  whole: {
    name: 'B. The finished window', words: ['begin', 'whole-what', 'whole-yours'],
    about: 'It starts at the end: every pane gold. Then the panes go clear, one after another, back round to the first, and the view moves in on it. They see what they are working towards before they begin.',
    async enter() {
      const gold = draw(Array(107).fill('g'), 'day', BIG), clear = draw(NONE, 'day', BIG);
      view(1, [[gold]]);
      setFull(`<div style="height:490px"></div><div class="c" style="font-size:22px;font-weight:600">${W('whole-what')}</div><div class="grow"></div><button class="btn main" data-pick="begin">${W('begin')}</button>${haveLink()}`);
      if (await pick() === 'have') return 'have';
      setFull('');
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 1000;
      await animate(3200, (p) => {
        g.clearRect(0, 0, 1000, 1000); g.drawImage(gold, 0, 0, 1000, 1000);
        g.save(); g.beginPath(); g.moveTo(500, 500); g.arc(500, 500, 500, -TURN / 4 + TURN * (1 - smooth(p)), TURN * .75); g.clip(); g.clearRect(0, 0, 1000, 1000); g.drawImage(clear, 0, 0, 1000, 1000); g.restore();
        view(1, [[c]]);
      });
      setFull(`<div style="height:490px"></div><div class="c rise" style="font-size:22px;font-weight:600">${W('whole-yours')}</div>`);
      await wait(1500); setFull('');
      await animate(2200, (p) => view(1 - smooth(p), [[clear]]));
    },
  },
  question: {
    name: 'C. The question first', words: ['have-a-go', 'dont-know', 'question-old'], read: { dark: true, note: 'question-old' },
    about: 'Question 1 over the window at night, too close to tell what it is. They have a go from memory, see the answer and read it out, or bring a window from another device. Their grade brings the daylight.',
    async enter() {
      view(0, [[draw(NONE, 'night', BIG)]]); veil(DUSK);
      const html = `${bigQ()}<div class="grow"></div><button class="link" data-pick="go">${W('have-a-go')}</button><button class="link" data-pick="unsure">${W('dont-know')}</button>${haveLink()}`;
      if (full.children.length) await swap(html, 'white'); else setFull(html, 'white'); // there at once if it is the first screen
      return pick();
    },
  },
  dust: {
    name: 'D. Wipe the glass', words: ['dust-wipe', 'dust-clear'],
    about: 'The window is there but hidden under dust. They wipe it with a finger, and daylight comes through wherever they have been. Then the view moves in on the first pane.',
    async enter() {
      const clear = draw(NONE, 'day', BIG);
      view(1, [[clear]]);
      setFull(`<canvas id="dust" width="390" height="780" style="position:absolute;inset:0;touch-action:none;cursor:grab;transition:opacity .9s"></canvas>
        <div class="c" id="wipe" style="position:relative;margin-top:462px;font-size:24px;font-weight:600;pointer-events:none;text-shadow:0 1px 8px #000">${W('dust-wipe')}</div><div class="grow" style="pointer-events:none"></div>
        <button class="btn" style="position:relative" data-pick="begin">${W('dust-clear')}</button><div style="position:relative">${haveLink()}</div>`, 'white');
      const c = el('#dust'), g = c.getContext('2d'), rand = rng(5), wiped = new Set();
      g.fillStyle = '#6b6254'; g.fillRect(0, 0, 390, 780);
      for (let i = 0; i < 2600; i++) { const s = rand() ** 6 * 60 + 1; g.fillStyle = rand() > .5 ? 'rgba(150,138,118,.13)' : 'rgba(40,35,28,.13)'; g.beginPath(); g.arc(rand() * 390, rand() * 780, s, 0, TURN); g.fill(); }
      g.globalCompositeOperation = 'destination-out'; // A hint of the window through the dust.
      g.globalAlpha = .3; g.fillStyle = '#000'; g.beginPath(); g.arc(195, 300, 165, 0, TURN); g.fill(); g.globalAlpha = 1;
      let from = null;
      const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 390, (e.clientY - r.top) / r.height * 780]; };
      const wipe = (e) => {
        if (!from) return;
        const to = at(e), n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 8) || 1;
        for (let i = 1; i <= n; i++) {
          const x = from[0] + (to[0] - from[0]) * i / n, y = from[1] + (to[1] - from[1]) * i / n, b = g.createRadialGradient(x, y, 8, x, y, 40);
          b.addColorStop(0, 'rgba(0,0,0,.8)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(x - 40, y - 40, 80, 80);
          if (Math.hypot(x - 195, y - 300) < 165) wiped.add(Math.floor(x / 40) + ',' + Math.floor(y / 40));
        }
        from = to; el('#wipe').style.opacity = 0;
        if (wiped.size > 24) { from = null; const f = picked; picked = null; f?.('begin'); } // about a third of the window
      };
      c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); from = at(e); wipe(e); };
      c.onpointermove = wipe; c.onpointerup = c.onpointercancel = () => (from = null);
      if (await pick() === 'have') return 'have';
      full.querySelectorAll('button, #wipe').forEach((b) => (b.style.visibility = 'hidden'));
      c.style.opacity = 0; await wait(still ? 0 : 1300); setFull('');
      await animate(2200, (p) => view(1 - smooth(p), [[clear]]));
    },
  },
  walk: {
    name: 'E. Walk in', words: ['walk-in'],
    about: 'A dark church with one small round light at the far end. They drag upwards to walk towards it, or tap to be taken, and it turns out to be the window. They go right up to the first pane.',
    async enter() {
      const clear = draw(NONE, 'day', BIG), small = draw(NONE, 'day', 800); let at = 0;
      const F = 260, END = 8, hue = (z) => { const k = Math.min(1, Math.max(0, z / 9)); return `rgb(${[14 + 74 * k, 15 + 66 * k, 22 + 56 * k].map(Math.round)})`; };
      // Looking down the church: x and y are measured from the window's centre, z is the distance ahead.
      const church = () => {
        view(1, [], hue(9)); const g = cam.getContext('2d'), X = (x, z) => 195 + x * F / z, Y = (y, z) => 300 + y * F / z, w = 10 - at;
        const ground = g.createLinearGradient(0, Y(1.6, w), 0, 780); ground.addColorStop(0, '#6a655f'); ground.addColorStop(.45, '#34312f'); ground.addColorStop(1, '#17181d');
        g.fillStyle = ground; g.fillRect(0, Y(1.6, w), 390, 780);
        for (const [z, x, col] of [[2.2, -.25, '120,170,230'], [3.4, .3, '240,205,110'], [4.6, -.1, '120,170,230']]) if (w - z > .4) {
          g.fillStyle = `rgba(${col},.3)`; g.beginPath(); g.ellipse(X(x, w - z), Y(1.6, w - z), .6 * F / (w - z), .13 * F / (w - z), 0, 0, TURN); g.fill(); }
        const r = 1.27 * F / w, glow = g.createRadialGradient(195, 300, r * .8, 195, 300, r * 2); glow.addColorStop(0, 'rgba(190,215,250,.55)'); glow.addColorStop(1, 'rgba(190,215,250,0)');
        g.fillStyle = glow; g.fillRect(0, 0, 390, 780); g.drawImage(small, 195 - r, 300 - r, 2 * r, 2 * r);
        const arch = (z) => { g.moveTo(X(-1.25, z), Y(1.6, z)); g.lineTo(X(-1.25, z), Y(-.5, z)); g.quadraticCurveTo(X(-1.15, z), Y(-1.5, z), X(0, z), Y(-2, z)); g.quadraticCurveTo(X(1.15, z), Y(-1.5, z), X(1.25, z), Y(-.5, z)); g.lineTo(X(1.25, z), Y(1.6, z)); };
        for (const stone of [8.7, 7.2, 5.7, 4.2, 2.7, 1.2]) {
          const z = stone - at; if (z < .25) continue;
          g.beginPath(); g.rect(-10, -10, 410, Y(1.6, z) + 10); // the wall stops at the floor
          arch(z);
          g.fillStyle = hue(z); g.fill('evenodd'); g.strokeStyle = 'rgba(200,205,220,.22)'; g.lineWidth = .06 * F / z;
          g.save(); g.beginPath(); g.rect(0, 0, 390, Y(1.6, z)); g.clip(); g.beginPath(); arch(z); g.stroke(); g.restore();
        }
      };
      church();
      setFull(`<div class="grow"></div><button class="btn main" data-pick="begin">${W('walk-in')}</button>${haveLink()}`, 'white');
      let y = null;
      full.style.touchAction = 'none';
      full.onpointerdown = (e) => { if (!e.target.closest('button')) { y = e.clientY; full.setPointerCapture(e.pointerId); } };
      const step = (d) => { at = Math.min(END, Math.max(0, at + d)); church(); if (at === END) { const f = picked; picked = null; f?.('begin'); } };
      full.onpointermove = (e) => { if (y !== null) { step((y - e.clientY) / phoneFit() / 75); y = e.clientY; } };
      full.onpointerup = full.onpointercancel = () => (y = null);
      full.onwheel = (e) => { e.preventDefault(); step(Math.abs(e.deltaY) / 250); };
      const got = await pick();
      full.onpointerdown = full.onpointermove = full.onpointerup = full.onpointercancel = full.onwheel = null; full.style.touchAction = '';
      if (got === 'have') return 'have';
      setFull(''); const from = at;
      if (from < END) await animate((END - from) * 560, (p) => { at = from + (END - from) * smooth(p); church(); });
      await animate(2200, (p) => view(1 - smooth(p), [[clear]], hue(9)));
    },
  },
  words: {
    name: 'F. Words of glass', words: [], read: { tiles: true },
    about: 'The quickest: there is no start screen. The answer is set out as pieces of clear glass, and each word fills with colour as it is said. Then the pieces come together as the first pane.',
    async enter() { view(0, [], PAPER); },
  },
  none: { name: 'No opening', words: [], about: 'Straight to Home, with nothing answered yet.' },
};

/* ---------- the steps every opening shares ---------- */
// Share of the answer's words that were given, in any order; close enough for a mockup.
function markTyped(text) {
  const ws = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/).filter(Boolean), got = ws(text), want = ws(QUESTIONS[0][1]);
  const share = want.filter((x) => { const i = got.indexOf(x); if (i < 0) return false; got.splice(i, 1); return true; }).length / want.length;
  return share > .9 ? 'g' : share > .7 ? 's' : share > .5 ? 'b' : 'n';
}
const privacyNote = () => `<div class="muted c" style="margin-top:14px;font-size:13px">${W('voice-note')} <button style="text-decoration:underline" data-pick="policy">Privacy policy</button></div>`;
async function showPolicy() {
  const page = S.page; S.page = 'privacy';
  await swap(`<div style="overflow:auto">${PAGES.privacy().replace(/<button class="icon".*?<\/button>/, '')}</div><button class="link" data-pick="back">${W('ask-another')}</button>`, 'plain');
  S.page = page; veil(''); await pick();
}
// The first screen, unless the browser has already been told yes or no. If they refuse, nothing is said: they type instead.
async function askMic() {
  S.mic = el('#mic').value;
  if (S.mic === 'ask') {
    view(0, [[draw(NONE, 'night', BIG)]]);
    let got;
    while (got !== 'allow' && got !== 'block') {
      veil(DUSK);
      const html = `<div class="bigq">${W('opening-mic')}</div><div class="grow"></div><button class="link" data-pick="ask">${W('mic-allow')}</button>${privacyNote()}`;
      if (full.children.length) await swap(html, 'white'); else setFull(html, 'white');
      got = await pick();
      if (got === 'policy') { await showPolicy(); continue; }
      full.insertAdjacentHTML('beforeend', '<div class="prompt"><b>catechesis.co.uk</b> wants to use your microphone<footer><button data-pick="block">Block</button><button data-pick="allow">Allow</button></footer></div>');
      while ((got = await pick()) !== 'allow' && got !== 'block'); // the browser's own question has to be answered
    }
    S.mic = got; S.told = true;
  }
  if (S.mic === 'block') S.ans = 'Type';
}
// They say or type the answer, starting at once. With `hidden` the answer isn't shown, so they give it from memory.
// Without the microphone, typing is the only way.
// Gives the grade, or 'have' if they already have a window.
async function readOut({ dark: white, note, tiles, hidden } = {}) {
  const kind = white ? 'white' : '', shade = white ? DUSK : tiles ? '' : 'rgba(248,247,244,.84)', small = note ? `<div class="muted" style="margin-top:16px">${W(note)}</div>` : '';
  const ask = (rest) => `${bigQ()}${hidden ? '' : `<div class="say ${tiles ? 'tiles' : ''}" style="font-size:23px;margin-top:22px">${A1.map((x) => `<span class="${tiles ? '' : 'said'}">${x}</span>`).join(' ')}</div>`}${small}<div class="grow"></div>${rest}`;
  const canSpeak = S.mic === 'allow';
  let mode = !canSpeak ? 'type' : tiles ? 'choose' : 'speak';
  for (;;) {
    veil(shade);
    if (mode === 'choose') await swap(ask(`<div class="c" style="font-size:21px;font-weight:600">${W('listen')}</div><button class="link" data-pick="speak">${W('use-mic')}</button><button class="link" data-pick="type">${W('type-instead')}</button>${privacyNote()}${haveLink()}`), kind);
    else if (mode === 'type') { await swap(ask(`${hidden ? '' : `<div class="c cue">${W('type-the')}</div>`}<textarea class="box" aria-label="Your answer"></textarea><div class="docks">${dock('Submit', 'check', 'data-pick="submit"', true)}</div>${canSpeak ? `<button class="link small" data-pick="speak">${W('use-mic')}</button>` : ''}`), kind); full.querySelector('textarea').focus({ preventScroll: true }); }
    else if (tiles) { // Each word fills with colour as it is said.
      setFull(ask(`${bars}<div class="grow"></div>`), kind); await wait(500);
      for (const s of full.querySelectorAll('.say span')) { s.classList.add('said'); await wait(290); }
      await wait(600); return 'g';
    } else await swap(ask(`${hidden ? '' : `<div class="c cue">${W('listen')}</div>`}${orb}<div class="docks">${dock('Restart', 'restart', 'data-pick="restart"')}${dock('Submit', 'check', 'data-pick="submit"', true)}<span class="dock"></span></div><button class="link small" data-pick="type">${W('type-answer')}</button>${S.told ? '' : privacyNote()}`), kind);
    const box = full.querySelector('textarea');
    if (tiles && box) box.oninput = () => { const n = box.value.split(/\s+/).filter(Boolean).length; full.querySelectorAll('.say span').forEach((s, i) => s.classList.toggle('said', i < n)); };
    let how;
    while ((how = await pick()) === 'restart') { full.querySelector('.dock svg').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], 650); full.querySelector('.orb').animate([{ opacity: .2 }, {}], 650); }
    if (how === 'have') return how;
    if (how === 'policy') await showPolicy();
    else if (how !== 'submit') mode = how;
    else if (mode === 'speak') { // The circle draws a breath and ripples while the answer is marked, as in the app.
      const o = full.querySelector('.orb');
      if (!still) { o.animate([{}, { transform: 'scale(.93)', offset: .35 }, {}], 420); [0, 180].forEach((delay) => { const r = document.createElement('u'); o.append(r); r.animate([{ opacity: .7, transform: 'none' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 800, delay, fill: 'both', easing: 'ease-out' }); }); }
      await wait(900); return 'g';
    }
    else if (box.value.trim()) {
      const grade = markTyped(box.value);
      if (grade !== 'n' || hidden) return grade;
      toast('No grade. Try again.');
    }
  }
}
// The grade and what it means, in light colours to go over the window.
const LIGHT = { g: '#ffdf80', s: '#e6eef6', b: '#ffc79a', n: 'inherit' };
const gradeText = (g) => `<div class="c grade"><b style="color:${LIGHT[g]}">${GRADE[g][0]}</b><span>${GRADE[g][2]}</span></div>`;
// The whole window glides into its place on Home, and the rest of Home comes in round it.
async function toHome() {
  await away(true); setFull(''); hideView();
  S.page = 'home'; render();
  glide(windowOf(), { x: 30, y: 135, w: 330, h: 330 }, 800); // where view(1) draws it
  slideIn(parts(screenEl), 0, 24, 80);
  await wait(900);
}
// Ends with 'answered' or 'synced'.
async function opening(key) {
  const { enter, read = {} } = OPENINGS[key];
  let grade;
  await askMic();
  do {
    grade = await enter();
    if (grade === 'go') {
      grade = await readOut({ ...read, hidden: true });
      if (grade === 'n') { // Then they are shown the answer to read out.
        await swap(`${bigQ()}<div class="grow"></div>${gradeText('n')}<div class="grow"></div>`, read.dark ? 'white' : '', 'on');
        await Promise.race([wait(2600), pick()]); picked = null; grade = 'unsure';
      }
    }
    if (!GRADE[grade] && grade !== 'have') grade = await readOut(read);
    if (grade === 'have' && await enterCode()) return 'synced';
  } while (grade === 'have');

  S.prog[0] = grade;
  const before = draw(NONE, read.dark ? 'night' : 'dawn', BIG), after = draw(S.prog, 'day', BIG), clear = draw(NONE, 'day', BIG), flash = glint(clear, after);
  if (read.tiles) { // The pieces draw together into the pane.
    const t = full.querySelector('.say'), b = place(t);
    t.style.transition = 'transform 1.1s ease-in, opacity .4s .8s'; t.style.transformOrigin = 'center'; t.style.transform = `translateY(${390 - b.y - b.h / 2}px) scale(.12, .5)`; t.style.opacity = 0;
    await wait(1100);
  }
  // Everything moves away and daylight comes up on the clear glass. The pane flashes, its colour fades up from the brightest
  // moment, and the grade comes in below it, over a soft shade so it can be read.
  await away(true); setFull(' '); veil('rgba(28,46,74,0)');
  await animate(1300, (p) => view(0, [...(read.tiles ? [] : [[before]]), [clear, smooth(p)]]));
  setFull(`<div class="grow"></div><div class="shade">${gradeText(grade)}</div>`, 'white', 'on');
  await animate(1400, (p) => view(0, [[clear], [after, smooth(Math.min(1, Math.max(0, (p - .25) / .55)))], [flash(p)]]));
  await Promise.race([wait(2200), pick()]); picked = null;
  if (!still) full.querySelector('.shade').animate([{}, { opacity: 0, transform: 'translateY(60px)' }], { duration: 600, fill: 'forwards', easing: 'ease-in' });
  await animate(3000, (p) => view(smooth(p), [[after]]));
  setFull(`<div style="height:490px"></div><div class="c rise" style="font-size:25px;font-weight:600">${W('first-pane')}</div><div class="c rise" style="margin-top:8px;animation-delay:.5s">${W('remaining')}</div><div class="grow"></div>
    <button class="btn main rise" style="animation-delay:1s" data-pick="on">${W('carry-on')}</button>`, '', 'on');
  await pick(); await toHome();
  return 'answered';
}
// The way in for someone with a window on another device. False if they choose to start a new one.
async function enterCode() {
  const night = draw(NONE, 'night', BIG);
  view(0, [[night]]);
  await swap(`<div class="grow"></div><label class="c" style="font-size:20px">${W('enter-code')}<input class="code" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false"></label><button class="btn main" data-pick="use">Use this code</button>
    <div class="c" style="margin-top:16px">${W('find-code')}</div><div class="grow"></div><div class="c">${W('no-code')}</div><button class="link" style="margin-top:4px" data-pick="new">${W('new-window')}</button>`, 'white');
  veil(DUSK);
  let next;
  while ((next = await pick()) === 'use' && !full.querySelector('input').value.trim()) full.querySelector('input').focus();
  if (next === 'new') return false;
  await away(true);
  veil('rgba(28,46,74,0)');
  const all = progress('some'), last = all.findLastIndex(Boolean) + 1; S.sync = true;
  setFull(' ');
  await animate(2600, (p) => view(smooth(p), [[night], [draw(NONE, 'day', BIG), smooth(p)]]));
  for (let i = 1; i <= last; i++) { S.prog = all.map((g, j) => (j < i ? g : null)); view(1, [[draw(S.prog)]]); await wait(70); }
  setFull(`<div style="height:490px"></div><div class="c rise" style="font-size:25px;font-weight:600">${W('welcome-back')}</div>`);
  await wait(1200); await toHome();
  return true;
}
