// The wording, the FAQs and the page round the phone.
const YOURS = {
  begin: 'Start',
  'have-a-go': 'Have a go',
  'dont-know': "I don't know",
  'have-window': 'I already have a window',
  listen: 'Read the answer',
  'use-mic': 'Use my voice',
  'type-instead': 'Type it instead',
  'type-answer': 'Type answer',
  'voice-note': 'Your voice is sent to OpenAI to be turned into text.',
  'first-pane': 'That one is yours.',
  remaining: '107 questions. 107 panes. 106 to go.',
  'carry-on': 'Carry on',
  'enter-code': 'Enter sync code',
  'find-code': 'Find your code in Settings > Sync across devices',
  'no-code': "Don't have a code?",
  'new-window': 'Start a new window',
  'welcome-back': '',
  'first-why': 'A quick look round',
  'first-window': 'This is your window. Each pane is a question: tap it to see your progress.',
  'first-categories': 'Choose a subject to practise here.',
  'first-reference': 'The catechism reference, with all questions and answers.',
  'first-widget': "You can put Jump in, or your window, on your phone's home screen. Hold an empty space there and choose Widgets.",
  'first-start': 'Jump in to start with questions picked for you.',
  'ask-read': 'Where can I read the whole catechism?',
  'ask-choose': 'How do I choose what to learn?',
  'ask-change': 'Can I change how I am taught?',
  'ask-show': 'How do I show someone my window?',
  'ask-carry': 'How do I keep my window on every device?',
  'ask-voice': 'What happens to my voice?',
  'ask-another': 'Back',
  faqs: 'FAQs',
  'answer-read': 'Tap twice to open a question',
  'answer-choose': 'Choose a category to practise it',
  'answer-change': 'Choose how much feedback you get and how you answer.',
  'answer-show': 'Share from the window page using the icon in the top right',
  'answer-carry': 'To sync progress, get a code and use it on all your devices. Keep the code safe: we cannot replace it.',
  'answer-voice': 'Voice recordings are sent to OpenAI to be transcribed',
};
const DRAFTS = {
  'opening-mic': 'Learn the catechism by saying it out loud.',
  'mic-allow': 'Allow microphone',
  'type-the': 'Type the answer',
  'whole-what': 'This is how it looks when you know them all.',
  'whole-yours': 'Yours starts here.',
  'question-old': 'People have learned this answer by heart for over 370 years.',
  'dust-wipe': 'Wipe the glass',
  'dust-clear': 'Clear it for me',
  'walk-in': 'Walk in',
  feedback: 'Give feedback',
  'feedback-hint': 'What do you like? What could be better?',
  'feedback-send': 'Send',
  'feedback-thanks': 'Sent. Thank you.',
  'pop-next': 'Next',
  'pop-done': 'Done',
  'pop-show': 'Show me',
  'pop-got': 'Got it',
  'pop-off': 'Turn off tips',
  'pop-off-note': 'Tips are off. Turn them back on in Settings.',
};
for (const k in TIP) TIP[k].slice(4).forEach((text, i) => {
  const key = partKey(k, i);
  if (YOURS[key] ?? DRAFTS[key]) throw new Error('Two wordings called ' + key);
  if (text[0] === '*') DRAFTS[key] = text.slice(1); else YOURS[key] = text;
});
const STORE = 'first-experience-play', edits = JSON.parse(localStorage.getItem(STORE) || '{}');
// The pop-up wording saved in the browser before 30 December 2026 is now in these files, and had instructions among it. It is set aside, once.
if (!localStorage.getItem(STORE + '-before')) {
  localStorage.setItem(STORE + '-before', JSON.stringify(edits));
  for (const k in edits) if (/-(why|says|then|then-2)$|^first-(?!pane)/.test(k)) delete edits[k];
  localStorage.setItem(STORE, JSON.stringify(edits));
}
const wording = (k) => edits[k] ?? YOURS[k] ?? DRAFTS[k];
function W(k) { if (wording(k) === undefined) throw new Error('No wording for ' + k); return `<span data-w="${k}">${esc(wording(k))}</span>`; }

// Used by every opening except 'none'.
const SHARED = ['opening-mic', 'mic-allow', 'have-window', 'listen', 'use-mic', 'type-instead', 'type-answer', 'type-the', 'voice-note', 'ask-another', 'first-pane', 'remaining', 'carry-on', 'enter-code', 'find-code', 'no-code', 'new-window', 'welcome-back'];

/* ---------- FAQs, a page in Settings ---------- */
// For each question, the way to the page that answers it: what is tapped on each page, then the page it ends on and its name.
const WAY = {
  read: [['home', '[data-go=catechism]'], ['catechism']],
  choose: [['home', '[data-go=categories]'], ['categories']],
  change: [['settings', '[data-go=options]'], ['options']],
  show: [['home', '[data-go=window]'], ['window', '[data-go=share]'], ['share']],
  carry: [['settings', '[data-go=sync]'], ['sync']],
  voice: [['settings', '[data-go=privacy]'], ['privacy']],
};
const NAMES = { read: 'Catechism Reference', choose: 'Categories', change: 'Learning options', show: 'Share your window', carry: 'Sync across devices', voice: 'Privacy policy' };
const TOPICS = Object.keys(WAY);
PAGES.faqs = () => top_(W('faqs')) + TOPICS.map((t) => `<details name="faq"><summary>${W('ask-' + t)}</summary><div>${W('answer-' + t)}<button class="btn" data-act="way" data-topic="${t}">${NAMES[t]} ›</button></div></details>`).join('');
// Taps its way to the page so they see where it lives. It ends if they tap somewhere themselves.
ACTS.way = async ({ topic }) => {
  const finger = el('#finger'), way = WAY[topic];
  go(way[0][0]);
  for (const [page, target] of way) {
    if (!target) return;
    await wait(550); if (S.page !== page) return;
    const t = screenEl.querySelector(target), b = place(t);
    finger.style.left = b.x + b.w / 2 + 'px'; finger.style.top = b.y + b.h / 2 + 'px';
    finger.classList.remove('go'); void finger.offsetWidth; finger.classList.add('go');
    await wait(620); if (S.page !== page) return;
    t.click();
  }
};

/* ---------- the page round the phone ---------- */
let first = OPENINGS[location.hash.slice(1)] ? location.hash.slice(1) : 'question';
// The wording, in the order they meet it.
const sections = () => ({
  ...(first === 'none' ? {} : { 'The opening': [...new Set([...OPENINGS[first].words, ...SHARED])] }),
  'Buttons on every pop-up': ['pop-next', 'pop-done', 'pop-show', 'pop-got', 'pop-off', 'pop-off-note'],
  'The feedback form': ['feedback', 'feedback-hint', 'feedback-send', 'feedback-thanks'],
  FAQs: ['faqs', ...TOPICS.flatMap((x) => ['ask-' + x, 'answer-' + x])],
});
// Stops whatever is playing and puts the phone back to a new user's.
function clear() {
  play++; picked = onPage = null; S = fresh();
  setFull(''); full.style.background = ''; hideView(); hidePop(); closeSheet();
  full.onpointerdown = full.onpointermove = full.onpointerup = full.onpointercancel = full.onwheel = null; full.style.touchAction = '';
  render();
}
async function start(skip) {
  history.replaceState(null, '', '#' + first);
  clear(); laterOn();
  document.querySelectorAll('[data-first]').forEach((b) => b.setAttribute('aria-current', b.dataset.first === first));
  el('#aboutFirst').textContent = OPENINGS[first].about; el('#skip').hidden = first === 'none';
  const field = (k) => `<label>${k}<textarea rows="1" data-k="${k}" class="${edits[k] === undefined && YOURS[k] === undefined ? 'draft' : ''}">${esc(wording(k))}</textarea></label>`;
  el('#words').innerHTML = Object.entries(sections()).map(([name, keys], i) => `<details ${i ? '' : 'open'}><summary>${name}</summary><div>${keys.map(field).join('')}</div></details>`).join('');
  // Someone who brings a window from another device has used the app already, so gets no first-day pop-ups.
  if (skip || first === 'none') return moment('first');
  if (await opening(first) !== 'synced') popUps(firstDay(), 'first-why', true);
}
const tab = (k) => `<button data-first="${k}">${OPENINGS[k].name}</button>`;
el('#firsts').innerHTML = `${tab('question')}<details><summary>Other openings</summary><div>${Object.keys(OPENINGS).filter((k) => k !== 'question').map(tab).join('')}</div></details>`;
el('#firsts').onclick = (e) => { if (e.target.dataset.first) { first = e.target.dataset.first; start(); } };
el('#again').onclick = () => start();
el('#mic').onchange = () => start();
el('#app').onchange = () => moment('first');
el('#skip').onclick = () => start(true);
el('#words').oninput = el('#list').oninput = (e) => {
  const k = e.target.dataset.k; edits[k] = e.target.value; e.target.classList.remove('draft');
  localStorage.setItem(STORE, JSON.stringify(edits));
  document.querySelectorAll(`[data-w="${k}"]`).forEach((s) => (s.textContent = edits[k]));
};
const copies = (button, text) => (el(button).onclick = async (e) => {
  const label = e.target.textContent;
  try { await navigator.clipboard.writeText(text()); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Could not copy'; }
  setTimeout(() => (e.target.textContent = label), 1500);
});
copies('#copy', () => Object.entries(sections()).map(([name, keys]) => `## ${name}\n\n` + keys.map((k) => `[${k}]\n${wording(k)}`).join('\n\n')).join('\n\n'));
copies('#copyAll', popUpsAsText);
// The two views: play it, or edit every pop-up with the phone alongside.
function show(editing) {
  document.body.classList.toggle('editing', editing);
  document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-current', (b.dataset.view === 'edit') === editing));
  if (!editing) return start();
  listPopUps(); seen = 'first0'; history.replaceState(null, '', '#pop-ups'); moment('first');
}
let seen = '';
el('#list').addEventListener('focusin', (e) => { const { see, at } = e.target.dataset; if (see && seen !== see + at) { seen = see + at; moment(see, +at); } });
document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => show(b.dataset.view === 'edit')));
show(location.hash === '#pop-ups');
