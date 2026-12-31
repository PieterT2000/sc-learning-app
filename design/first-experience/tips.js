// The pop-ups. Each says why it has appeared, then what may help, and points at it.
const FIRST_DAY = [
  ['first-window', 'home', '[data-go=window]'],
  ['first-categories', 'home', '[data-go=categories]'],
  ['first-reference', 'home', '[data-go=catechism]'],
  ['first-widget', 'home', null], // only in the Android app
  ['first-start', 'home', '[data-practise]'],
];
const firstDay = () => FIRST_DAY.filter(([key]) => key !== 'first-widget' || el('#app').value === 'android' || document.body.classList.contains('editing'));
// Panes 1 to n answered, with a mix of grades.
const firstOnes = (n, grades = ['g', 's', 'g', 'b', 'g']) => Array.from({ length: 107 }, (_, i) => (i < n ? grades[i % grades.length] : null));
const all = (g) => Array(107).fill(g);
const asking = (n) => ({ prog: firstOnes(n - 1), queue: [n, n + 1, n + 2], result: null });
const graded = (n, result, more) => ({ ...asking(n), result, ...more });
const known = (n, more) => ({ prog: firstOnes(n), ...more });

// key: [name, when it appears, the phone's state, [[page, what it points at], then the page it leads to], why, what it says, what it says there]. '*' marks wording that is still a draft.
const TIPS = {
  'Their first time': {
    start: ['How to answer', 'As their first practice session starts, before the question is read.', asking(2), [['practise', '[data-act=submit] i']],
      'Your first session', 'Speak your answer, then wait 10 seconds, or tap Submit.'],
    chips: ['Reading a result, and reporting it', 'The first result in their first session.', graded(2, 's'), [['practise', '.chips'], ['practise', '.flag']],
      'Your answer', 'Green words are right, red are wrong, and grey were missed.', 'If you think a grade is wrong, tap the flag. You can send it to us at the end of the session. This is very important as it helps us make Catechesis more accurate for everyone!'],
    feedback: ['Asking for feedback', 'The first time they open Settings.', known(6), [['settings', '[data-act=feedback]']],
      'Settings', 'We want to hear from you! Tell us feature ideas, things that bug you, things you love and even how your day has been...'],
  },
  'While practising': {
    think: ['Time to think', 'The first time nothing is heard.', asking(4), [['practise', '.orb']],
      "We didn't hear anything", 'Need time to think? Tap anywhere to pause.'],
    retry: ['Try again now, after a Silver', 'Their first Silver.', graded(3, 's'), [['practise', '[data-act=retry] i']],
      'Silver answer', 'If you want that perfect gold answer, tap retry to have another go, or wait for the end of the session.'],
    retryBronze: ['Try again now, after a Bronze', 'Their first Bronze.', graded(3, 'b'), [['practise', '[data-act=retry] i']],
      '*Bronze answer', 'If you want that perfect gold answer, tap retry to have another go, or wait for the end of the session.'],
    retryNone: ['Try again now, after No grade', 'The first time they get No grade.', graded(3, 'n'), [['practise', '[data-act=retry] i']],
      '*No grade this time', 'If you want that perfect gold answer, tap retry to have another go, or wait for the end of the session.'],
    hold: ['Hold a result', 'A result with corrections moved on by itself for the first time. Shown on the next result.', graded(5, 'b'), [['practise', '.result .medal']],
      'The last question moved on by itself', 'Tap anywhere to pause and read your feedback.'],
    cut: ['Cut off too soon', 'Two answers in a row were submitted by silence with the end missing.', graded(6, 'n'), [['practise', '[data-go=options]'], ['options', '#listen']],
      'Your last two answers stopped before the end', 'Did we cut you off? You can have longer pauses.', 'Raise this to give yourself longer to think between words.'],
    hurry: ['Results are too slow', 'They tap Next early on five results in a row.', graded(9, 'g'), [['practise', '[data-go=options]'], ['options', '#review']],
      'You keep tapping Next early', 'Results can move on sooner by themselves.', 'Lower this to shorten the wait time.'],
    linger: ['Results are too fast', 'They pause three results in one session.', graded(9, 'b'), [['practise', '[data-go=options]'], ['options', '#review']],
      "You've paused three results", 'Results can stay for longer.', 'Raise this. To remove wait time, move it right to the end.'],
    flag: ['A grade that seems wrong', 'The same word is marked wrong twice on one question.', graded(8, 's'), [['practise', '.flag']],
      'The same word was marked wrong twice', 'If you did say it right, tap the flag to report it to us.'],
    own: ['Right idea, own words', 'Three Bronzes in a row.', graded(10, 'b'), [['practise', '.answer']],
      'Get beyond bronze', "For a higher grade, learn the catechism's own words. They are under every result or on the catechism reference page."],
    golds: ['Going well', 'Five Golds in a row, with Feedback on Full.', graded(12, 'g'), [['practise', '[data-go=options]'], ['options', '#feedback']],
      "You're on fire!", 'If you want less feedback, go to options.', 'Change to limited or none for less feedback.'],
  },
  'At the end of a session': {
    again: ['Go over the weak ones', 'Their first review page with an answer below Gold.', known(6), [['review', '[data-r=below] i']],
      'Well done!', "Practise the ones you didn't get right."],
    better: ['What improved', 'The first session in which a grade went up.', known(6), [['review', '[data-r=improved]']],
      'You improved your grades', 'Tap here to see which ones.'],
    send: ['Send what they flagged', 'They reach the review page with a grade flagged and not sent.', known(6, { flagged: true }), [['review', '[data-r=send]']],
      'You flagged an answer', 'Send it before you leave this page, or it will be lost.'],
  },
  'Back on Home': {
    resume: ['Pick up again', 'They ended a session part way, within the last three days.', known(9, { jump: ['10–12', 'Pick up where you left off'] }), [['home', '[data-practise]']],
      'You stopped part way through', 'Jump in carries on from where you left off.'],
    stuck: ['Stuck on a question', 'No grade twice on the same question.', known(9), [['home', '[data-go=catechism]'], ['catechism', '[data-q="9"]']],
      'Stuck on Question 9?', 'Study it with its scripture references.', 'Tap twice to open a question: once to zoom in, once to select.'],
    skipped: ['Skipping', 'They skip three questions in one session.', known(9), [['home', '[data-go=catechism]']],
      'You skipped some', 'You can read any answer here before you practise it.'],
    grades: ['What the grades mean', 'Once, on a random visit to Home, when they have a Silver or a Bronze.', known(3), [['home', '[data-go=settings]'], ['settings', '[data-go=grading]']],
      '*Got a Silver or a Bronze?', 'You can see what it takes to turn it Gold.', 'Each grade is explained here, with examples.'],
    slipped: ['A Gold slips', 'A question that was Gold is answered less well.', known(12), [['home', '[data-go=window]']],
      'Lost your gold on Question 3?', "Don't worry, your window still keeps your best grades."],
    away: ['Back after a break', 'They have not practised for two weeks.', known(20, { jump: ['3–8', '6 to refresh'] }), [['home', '[data-practise]']],
      "It's been two weeks", 'Jump in brings back questions you may have started to forget.'],
    choose: ['Always uses Jump in', 'Five sessions started from Jump in, and none from Categories.', known(26), [['home', '[data-go=categories]']],
      'You always use Jump in', 'If there is a subject you want to learn, like Prayer, you can choose it here.'],
    jump: ['Always picks a category', 'Five sessions started from Categories, and none from Jump in.', known(26, { jump: ['22–27', '1 new · 5 to strengthen'] }), [['home', '[data-practise]']],
      'You always choose a category', 'Not sure what to do next? Jump in finds the questions that need work.'],
    long: ['Sessions too long', 'Two sessions of more than 12 questions were left unfinished.', known(16), [['home', '[data-go=categories]']],
      'Your last two long sessions were cut short', 'Categories has shorter sections too. Some are only two questions.'],
    ears: ['Practises without looking', 'Three sessions in a row without touching the screen.', known(30), [['home', '[data-go=settings]'], ['settings', '[data-go=options]'], ['options', '#separate']],
      'You practise without touching the screen', 'You can have more read out to you after each answer.', 'It is in Learning options.', 'Turn this on, then choose Full under Auditory to hear the whole answer.'],
    typing: ['Always types', 'Three sessions typed by choice, with a connection and a working microphone.', known(18, { ans: 'Type' }), [['home', '[data-go=settings]'], ['settings', '[data-go=options]'], ['options', '#answering']],
      'You have typed your last three sessions', 'Try speaking your answers.', 'It is in Learning options.', 'Choose Speak to answer out loud.'],
    mic: ['Microphone trouble', 'A session switched to typing because nothing was heard, or the microphone was blocked.', known(7), [['home', '[data-go=settings]'], ['settings', '[data-go=mic]']],
      "We couldn't hear you last time", 'You can check your microphone in Settings.', 'This finds out what is wrong, and takes about a minute.'],
  },
  'Finding their way round': {
    window: ['The window page', 'The first time they open it.', known(8), [['window', '[data-panes]']],
      'Your first time on this page', 'Every pane is a question. Tap one to see which.'],
    medals: ['Pick by grade', 'They open the window with five or more questions at Silver.', known(26), [['window', '[data-m=s]']],
      'You have five Silvers', 'Tap the silver medal to choose them all, then practise them together.'],
    several: ['Pick several panes', 'They tap three panes, one after another, without starting.', known(26, { pane: 14 }), [['window', '[data-panes]']],
      'Tap and drag', 'To practise several, hold one and then drag across the others.'],
    categories: ['The Categories page', 'The first time they open it.', known(8), [['categories', '[data-cat="0"]']],
      'Your first time on this page', 'Choose a category to see its questions, and practise them'],
    together: ['Several categories', 'They do two categories one straight after the other.', known(26), [['categories', '[data-cat="1"]']],
      'You practised two in a row', 'To select multiple, tap and hold.'],
    reference: ['The reference page', 'The first time they open it.', known(8), [['catechism', '[data-q="1"]'], ['catechism', '[data-q="13"]'], ['catechism', '[data-search]']],
      'Your first time on this page', 'Tap twice to open a question: once to zoom in, once to select.', '*The change of colour shows where each category begins.', 'Search by its number, or by any words in the question or answer.'],
    near: ['Zoomed in', 'The first time they zoom in on Catechism Reference.', known(8, { q: 14 }), [['catechism', '.near .on']],
      '*You have zoomed in', '*Tap a question to open it, with its answer and scripture references.'],
    card: ['A question opened', 'The first time they open a question in Catechism Reference.', known(8, { q: 14 }), [['question', '.verses'], ['question', '[data-act=hide]']],
      '*Your first time opening a question', '*These are the scripture references for the answer.', '*Use it as a flashcard: hide the answer to test yourself, then tap again to check.'],
    past: ['Past answers', 'They open a question they have answered twice or more.', known(26, { q: 14 }), [['question', '.past']],
      'You have answered this before', 'See the answers you gave, and what you missed.'],
  },
  Milestones: {
    show: ['A category finished', 'They answer the last question in a category.', known(12), [['home', '[data-go=window]'], ['window', '[data-go=share]']],
      'You have finished a whole category: God', 'Your window is worth showing someone.', 'Share from the window page using the icon in the top right'],
    ten: ['Ten sessions', 'Their tenth session.', known(34), [['home', '[data-go=settings]'], ['settings', '[data-go=history]']],
      'You have done ten sessions', 'Look back on them to see your history.', 'Open a session to see your answers, or to practise it again.'],
    month: ['A month of learning', 'A month after their first answer, with 20 panes or more.', known(40), [['home', '[data-go=window]'], ['window', '[data-play]']],
      'You started a month ago', 'You can watch your window fill up, from the first pane until today.', 'Press play.'],
    half: ['Half the window', 'Their 54th pane.', known(54), [['home', '[data-go=window]'], ['window', '[data-full]']],
      'Half your window is filled', 'It is worth a closer look.', 'See it on the full screen.'],
    nearly: ['Fifteen to go', 'When only 15 questions are left unanswered or without a grade.', { prog: firstOnes(92), jump: ['93–98', '6 new'] }, [['home', '[data-practise]']],
      '*Only 15 to go', '*Jump in to fill the rest of your window.'],
    allBronze: ['The whole window Bronze or better', 'Every question has reached Bronze, with some still at Bronze.', { prog: firstOnes(107) }, [['home', '[data-go=window]'], ['window', '[data-go=share]'], ['window', '[data-m=b]']],
      '*You have answered all 107 questions', '*Every pane is Bronze or better. Your window is full!', '*Share your window here.', '*Next, aim for Silver: tap here to choose all your Bronzes.'],
    allSilver: ['The whole window Silver or better', 'Every question has reached Silver, with some still at Silver.', { prog: firstOnes(107, ['g', 's']) }, [['home', '[data-go=window]'], ['window', '[data-go=share]'], ['window', '[data-m=s]']],
      '*Not a Bronze in sight', '*Every pane is Silver or better. You are almost word perfect!', '*Share your window here.', '*Next, go for Gold: tap here to choose all your Silvers.'],
    allGold: ['The whole window Gold', 'Every question has reached Gold.', { prog: all('g'), jump: ['1–6', 'All Gold: keep the oldest fresh'] }, [['home', '[data-go=window]'], ['window', '[data-go=share]'], ['home', '[data-practise]']],
      '*A true master', '*Every pane is Gold. You are one of a kind!', '*Share your window here.', '*Keep your memory fresh, starting with what you practised longest ago.'],
  },
  'Keeping their progress': {
    carry: ['Turn on sync', 'A week of progress, with sync off.', known(24), [['home', '[data-go=settings]'], ['settings', '[data-go=sync]']],
      'Your progress is on device only', 'You can sync your window to your other devices.', 'To sync progress, get a code and use it on all your devices. Keep the code safe: we cannot replace it.'],
    syncAgain: ['Turn on sync, a second time', '50 panes, with sync still off after they were told about it.', known(50), [['home', '[data-go=settings]'], ['settings', '[data-go=sync]']],
      'Almost halfway', 'You are learning lots: save your progress by syncing to the server.', '*Turn it on here to get your code.'],
    install: ['Add to the home screen', 'Their third day, using the app in a browser.', known(14), [['home', null]],
      'Catechesis is better in the app', "Add Catechesis to your home screen, from your browser's menu, to open it like any other app."],
  },
};
const TIP = Object.assign({}, ...Object.values(TIPS));
// The wording key of each part of a pop-up: its header, then what it says at each step.
const partKey = (k, i) => `${k}-${['why', 'says', 'then', 'then-2'][i]}`;

const hidePop = () => { ring.classList.remove('on'); pop.classList.remove('on'); };
// Shows pop-ups one after another. Each step: [wording key, page, what it points at]. They can tap the button, or the thing itself.
// The first day's wait for them if they wander off. For the others, wandering off ends it.
async function popUps(steps, why, tour, at = 0) {
  if (S.page !== steps[at][1]) go(steps[at][1]);
  await wait(500);
  for (const [i, [key, page, target]] of steps.entries()) {
    if (i < at) continue;
    if (i > at) { pop.classList.remove('on'); if (S.page !== page) { ring.classList.remove('on'); go(page); await wait(420); } else await wait(180); }
    const last = i === steps.length - 1, t = target && screenEl.querySelector(target);
    if (target && !t) throw new Error(`Nothing at ${target} on ${page}`);
    t?.scrollIntoView({ block: 'nearest' });
    const b = t ? place(t) : { x: 195, y: 300, w: 0, h: 0 }, pad = t ? 6 : 0;
    ring.classList.toggle('bare', !t);
    const arriving = !ring.classList.contains('on');
    if (arriving) ring.style.transition = 'none'; // it fades in where it is, and glides only from one thing to the next
    Object.assign(ring.style, { left: b.x - pad + 'px', top: b.y - pad + 'px', width: b.w + 2 * pad + 'px', height: b.h + 2 * pad + 'px', borderRadius: t && getComputedStyle(t).borderRadius.startsWith('50%') ? '50%' : '18px' });
    void ring.offsetWidth; ring.style.transition = ''; ring.classList.add('on');
    const above = b.y + b.h > 540, left = Math.max(12, Math.min(98, b.x + b.w / 2 - 140));
    pop.innerHTML = `<div class="bubble ${above ? 'above' : ''} ${t ? '' : 'bare'}" role="dialog" style="--tip:${Math.max(24, Math.min(256, b.x + b.w / 2 - left))}px"><button class="shut" aria-label="Close" data-pick="skip">${icon('x', 16)}</button>
      <div class="why">${W(why)}</div><div>${W(key)}</div>
      <footer>${tour ? `<span>${i + 1} / ${steps.length}</span>` : `<button data-pick="off">${W('pop-off')}</button>`}<button class="next" data-pick="next">${W(tour ? (last ? 'pop-done' : 'pop-next') : last ? 'pop-got' : steps[i + 1][1] === page ? 'pop-next' : 'pop-show')}</button></footer></div>`;
    Object.assign(pop.style, { left: left + 'px', top: above ? 'auto' : b.y + b.h + 20 + 'px', bottom: above ? 780 - b.y + 20 + 'px' : 'auto' });
    pop.classList.add('on');
    const got = await inPlay((ok) => {
      picked = ok;
      if (last) t?.addEventListener('click', () => ok('skip'), { once: true }); // They have found it.
      onPage = (p) => { if (p === steps[i + 1]?.[1]) return ok('next'); hidePop(); picked = null; if (last || !tour || p === 'practise') ok('skip'); };
    });
    onPage = null; picked = null;
    if (got === 'off') { S.tips = false; toast(wording('pop-off-note')); }
    if (got !== 'next') break;
  }
  hidePop();
}
async function moment(k, at = 0) {
  const grade = S.prog[0] ?? 'g'; // what they got in the opening
  clear();
  document.querySelectorAll('#moments button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.moment === k));
  if (k === 'faqs') { S.prog = firstOnes(1); go('settings'); await wait(500); go('faqs'); return; }
  if (k === 'first') { if (first !== 'none') S.prog[0] = grade; go('home'); return popUps(firstDay(), 'first-why', true, at); }
  const [, , state, places] = TIP[k];
  Object.assign(S, structuredClone(state), { page: places[at][0] }); render();
  return popUps(places.map(([page, target], i) => [partKey(k, i + 1), page, target]), partKey(k, 0), false, at);
}
function laterOn() {
  const button = (k, name, when = '') => `<button data-moment="${k}">${name}${when && `<small>${when}</small>`}</button>`;
  el('#moments').innerHTML = button('first', 'The first day', 'Straight after the opening.') + Object.entries(TIPS).map(([group, tips]) => `<details><summary>${group} (${Object.keys(tips).length})</summary><div>${Object.entries(tips).map(([k, [name, when]]) => button(k, name, when)).join('')}</div></details>`).join('') + button('faqs', 'FAQs, in Settings');
  el('#moments').onclick = (e) => { const b = e.target.closest('[data-moment]'); if (b) moment(b.dataset.moment); };
}

/* ---------- every pop-up in one list, to edit ---------- */
const PAGE = { home: 'Home', settings: 'Settings', options: 'Learning options', practise: 'Practice', review: 'End of session', catechism: 'Catechism Reference', question: 'A question in Catechism Reference', categories: 'Categories', window: 'Your window' };
const THING = {
  '[data-go=window]': 'The window', '[data-go=categories]': 'Practise Category', '[data-go=catechism]': 'Catechism Reference', '[data-go=settings]': 'Settings', '[data-practise]': 'Jump in',
  '[data-act=submit] i': 'Submit', '.orb': 'The listening circle', '.chips': 'The coloured words', '.flag': 'The flag', '[data-act=retry] i': 'Retry', '.result .medal': 'The medal', '.answer': 'The answer',
  '[data-go=options]': 'Learning options', '#listen': 'Listening time', '#review': 'Feedback review time', '#feedback': 'Feedback', '#separate': 'Separate visual and auditory feedback', '#answering': 'Answering',
  '[data-r=below] i': 'Retry silver and below', '[data-r=next] i': 'Next', '[data-r=improved]': 'Improved', '[data-r=send]': 'Send report', '[data-act=feedback]': 'Give feedback',
  '[data-q="9"]': 'Question 9', '[data-q="1"]': 'Question 1', '[data-q="13"]': 'Question 13, where The Fall begins', '.near .on': 'A question, zoomed in', '.verses': 'The scripture references', '[data-act=hide]': 'Hide answer', '[data-search]': 'Search', '.past': 'See my answer history', '[data-panes]': 'The window', '[data-m=s]': 'The silver medal', '[data-m=b]': 'The bronze medal',
  '[data-cat="0"]': 'God', '[data-cat="1"]': 'The Fall', '[data-go=share]': 'Share', '[data-play]': 'Play', '[data-full]': 'Full screen',
  '[data-go=grading]': 'How grading works', '[data-go=mic]': 'Microphone test', '[data-go=history]': 'Session history', '[data-go=sync]': 'Sync across devices',
};
const thing = (page, target) => (target === null ? 'Nothing' : page === 'practise' && target === '[data-go=options]' ? 'Options (three dots)' : THING[target]);
// [group, [[key, name, when, the header's wording key, [[page, what it highlights, the wording key], ...]], ...]]
const everyPopUp = () => [
  ['The first day', [['first', 'A quick look round', 'On Home, straight after the opening. The widget step is only in the Android app.', 'first-why', FIRST_DAY.map(([key, page, target]) => [page, thing(page, target), key])]]],
  ...Object.entries(TIPS).map(([group, tips]) => [group, Object.entries(tips).map(([k, [name, when, , places]]) => [k, name, when, partKey(k, 0), places.map(([page, target], i) => [page, thing(page, target), partKey(k, i + 1)])])]),
];
const words = (key, k, i) => `<textarea rows="1" data-k="${key}" data-see="${k}" data-at="${i}" class="${edits[key] === undefined && YOURS[key] === undefined ? 'draft' : ''}">${esc(wording(key))}</textarea>`;
function listPopUps() {
  let n = 0;
  el('#list').innerHTML = everyPopUp().map(([group, cases]) => `<h2>${group}</h2>${cases.map(([k, name, when, why, steps]) => `<article>
    <h3>${++n}. ${name}</h3><p>${when}</p><label><b>Header</b>${words(why, k, 0)}</label>
    ${steps.map(([page, what, key], i) => `<label><b>Details${steps.length > 1 ? ` ${i + 1} of ${steps.length}` : ''}</b><i>${PAGE[page]} › ${what === 'Nothing' ? 'nothing highlighted' : what}</i>${words(key, k, i)}</label>`).join('')}</article>`).join('')}`).join('');
}
const popUpsAsText = () => { let n = 0; return everyPopUp().map(([group, cases]) => `## ${group}\n\n` + cases.map(([, name, when, why, steps]) => `${++n}. ${name}\nWhen: ${when}\nHeader: ${wording(why)}\n` + steps.map(([page, what, key]) => `Highlights: ${PAGE[page]} › ${what}\nDetails: ${wording(key)}`).join('\n')).join('\n\n')).join('\n\n'); };
