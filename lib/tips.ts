/**
 * The pop-ups that show people round (components/Tips.tsx draws them), and when each one appears.
 * Their wording was edited in design/first-experience/play.html.
 *
 * Each says why it has appeared, then points at what may help. The rules:
 *  - at most one each time they come to Home from outside it, and two in a practice session;
 *  - never while someone is answering: in a session, only before the first question, on a result, or after a miss;
 *  - each appears once, and not at all once they have used what it points at (`unless`);
 *  - none after "Turn off tips", until Tips is turned back on in Settings.
 *
 * What has been shown and used is kept in localStorage. Self-test: `npm run test:tips`.
 */
import { recommendJumpIn } from './jumpIn';
import { LEVEL_RANK } from './levels';
import { attemptTimes, getMarkCounts, lowestMedal, questionMark, type ProgressState, type Settings } from './progressStore';
import { idsForQuestionSet, QUESTION_SETS } from './questionSets';
import type { SessionRecord } from './sessionStore';

/** One bubble: what it says, the page it is on, and what it points at (a data-tip name or a CSS selector; null for nothing). */
export interface TipStep {
  page: string;
  at: string | null;
  says: string;
  /** Pressed to bring `at` into view, if it isn't: a button that shows more, or Back. */
  via?: string;
}
export interface Tip {
  why: string;
  steps: TipStep[];
  /** Not shown once this data-tip has been used. */
  unless?: string;
  /** Shown in a practice session, which has room for two. */
  session?: boolean;
}

const s = (page: string, at: string | null, says: string, via?: string): TipStep => ({ page, at, says, via });
const SHARE = 'Share your window here.';
const RETRY = 'If you want that perfect gold answer, tap retry to have another go, or wait for the end of the session.';
const OPTIONS = '[data-tip="all-options"]';

/** The first day, straight after the opening. The widget step is for the Android app alone. */
export const TOUR: Tip = {
  why: 'A quick look round',
  steps: [
    s('home', 'window', 'This is your window. Each pane is a question: tap it to see your progress.'),
    s('home', 'window', 'Your window loses progress over time. Keep practising to stay on top of it!'),
    s('home', 'window', "Don't worry, grades take a long time to go: gold takes 3 months, silver takes 6 months and bronze takes 1 year."),
    s('home', 'categories', 'Choose a subject to practise here.'),
    s('home', 'reference', 'The catechism reference, with all questions and answers.'),
    s('home', null, "You can put Jump in, or your window, on your phone's home screen. Hold an empty space there and choose Widgets."),
    s('home', 'jump-in', 'Jump in to start with questions picked for you.'),
  ],
};

/** `{x}` in the wording is filled in as it is shown. */
export const TIPS = {
  // Their first time
  start: { session: true, why: 'Your first session', steps: [s('practise', 'submit', 'Speak your answer, then wait {wait}, or tap Submit.')] },
  startTyped: { session: true, why: 'Your first session', steps: [s('practise', 'submit', 'Type your answer, then tap Submit.')] },
  chips: {
    session: true,
    why: 'Your answer',
    steps: [
      s('practise', 'chips', 'Green words are right, red are wrong, and grey were missed.'),
      s('practise', 'flag', 'If you think a grade is wrong, tap the flag. You can send it to us at the end of the session. This is very important as it helps us make Catechesis more accurate for everyone!'),
    ],
  },
  feedback: { why: 'Settings', unless: 'feedback', steps: [s('settings', 'feedback', 'We want to hear from you! Tell us feature ideas, things that bug you, things you love and even how your day has been...')] },

  // While practising
  think: { session: true, why: "We didn't hear anything", steps: [s('practise', 'orb', 'Need time to think? Tap anywhere to pause.')] },
  retry: { session: true, unless: 'retry', why: 'Silver answer', steps: [s('practise', 'retry', RETRY)] },
  retryBronze: { session: true, unless: 'retry', why: 'Bronze answer', steps: [s('practise', 'retry', RETRY)] },
  retryNone: { session: true, unless: 'retry', why: 'No grade this time', steps: [s('practise', 'retry', RETRY)] },
  hold: { session: true, unless: 'pause', why: 'The last question moved on by itself', steps: [s('practise', 'orb', 'Tap anywhere to pause and read your feedback.')] },
  cut: {
    session: true,
    unless: 'opt-listen',
    why: 'Your last two answers stopped before the end',
    steps: [s('practise', 'options', 'Did we cut you off? You can have longer pauses.'), s('options', 'opt-listen', 'Raise this to give yourself longer to think between words.', OPTIONS)],
  },
  hurry: {
    session: true,
    unless: 'opt-next',
    why: 'You keep tapping Next early',
    steps: [s('practise', 'options', 'Results can move on sooner by themselves.'), s('options', 'opt-next', 'Lower this to shorten the wait time.')],
  },
  linger: {
    session: true,
    unless: 'opt-next',
    why: "You've paused three results",
    steps: [s('practise', 'options', 'Results can stay for longer.'), s('options', 'opt-next', 'Raise this. To remove wait time, move it right to the end.')],
  },
  flag: { session: true, unless: 'flag', why: 'The same word was marked wrong twice', steps: [s('practise', 'flag', 'If you did say it right, tap the flag to report it to us.')] },
  own: { session: true, why: 'Get beyond bronze', steps: [s('practise', 'answer', "For a higher grade, learn the catechism's own words. They are under every result or on the catechism reference page.")] },
  golds: {
    session: true,
    unless: 'opt-feedback',
    why: "You're on fire!",
    steps: [s('practise', 'options', 'If you want less feedback, go to options.'), s('options', 'opt-feedback', 'Change to limited or none for less feedback.')],
  },

  // At the end of a session
  again: { unless: 'retry-below', why: 'Well done!', steps: [s('review', 'retry-below', "Practise the ones you didn't get right.")] },
  better: { unless: 'improved', why: 'You improved your grades', steps: [s('review', 'improved', 'Tap here to see which ones.')] },
  send: { why: 'You flagged an answer', steps: [s('review', 'send', 'Send it before you leave this page, or it will be lost.')] },

  // Back on Home
  resume: { why: 'You stopped part way through', steps: [s('home', 'jump-in', 'Jump in carries on from where you left off.')] },
  stuck: {
    why: 'Stuck on Question {q}?',
    steps: [s('home', 'reference', 'Study it with its scripture references.'), s('catechism', '[data-id="{q}"]', 'Tap twice to open a question: once to zoom in, once to select.')],
  },
  skipped: { why: 'You skipped some', steps: [s('home', 'reference', 'You can read any answer here before you practise it.')] },
  grades: {
    unless: 'grading',
    why: 'Got a Silver or a Bronze?',
    steps: [s('home', 'settings', 'You can see what it takes to turn it Gold.'), s('settings', 'grading', 'Each grade is explained here, with examples.')],
  },
  slipped: { why: 'Lost your gold on Question {q}?', steps: [s('home', 'window', "Don't worry, your window still keeps your best grades.")] },
  away: { why: "It's been {weeks} weeks", steps: [s('home', 'jump-in', 'Jump in brings back questions you may have started to forget.')] },
  choose: { why: 'You always use Jump in', steps: [s('home', 'categories', 'If there is a subject you want to learn, like Prayer, you can choose it here.')] },
  jump: { why: 'You always choose a category', steps: [s('home', 'jump-in', 'Not sure what to do next? Jump in finds the questions that need work.')] },
  long: { why: 'Your last two long sessions were cut short', steps: [s('home', 'categories', 'Categories has shorter sections too. Some are only two questions.')] },
  ears: {
    unless: 'opt-separate',
    why: 'You practise without touching the screen',
    steps: [
      s('home', 'settings', 'You can have more read out to you after each answer.'),
      s('settings', 'options', 'It is in Learning options.'),
      s('options', 'opt-separate', 'Turn this on, then choose Full under Auditory to hear the whole answer.'),
    ],
  },
  typing: {
    unless: 'opt-answering',
    why: 'You have typed your last three sessions',
    steps: [s('home', 'settings', 'Try speaking your answers.'), s('settings', 'options', 'It is in Learning options.'), s('options', 'opt-answering', 'Choose Speak to answer out loud.')],
  },
  mic: {
    unless: 'mic',
    why: "We couldn't hear you last time",
    steps: [s('home', 'settings', 'You can check your microphone in Settings.'), s('settings', 'mic', 'This finds out what is wrong, and takes about a minute.')],
  },

  // Grades disappearing (docs/deteriorating-window.md). Home shows `gone` itself, once the panes have gone clear.
  gone: { why: '{what}', steps: [s('home', 'window', 'Jump back in!')] },
  best: { why: 'A grade disappeared', steps: [s('window', 'best', 'You can always see your best ever window here.')] },

  // Finding their way round
  window: { why: 'Your first time on this page', steps: [s('window', 'panes', 'Every pane is a question. Tap one to see which.')] },
  begin: { unless: 'start', why: 'Ready to practise?', steps: [s('window', 'start', 'Tap Start to practise {it}.')] },
  medals: { unless: 'medal-silver', why: 'You have {n} Silvers', steps: [s('window', 'medal-silver', 'Tap the silver medal to choose them all, then practise them together.')] },
  several: { unless: 'several', why: 'Tap and drag', steps: [s('window', 'panes', 'To practise several, hold one and then drag across the others.')] },
  categories: { why: 'Your first time on this page', steps: [s('categories', '[data-tip="category"]', 'Choose a category to see its questions, and practise them')] },
  together: { unless: 'several-categories', why: 'You practised two in a row', steps: [s('categories', '[data-tip="category"]', 'To select multiple, tap and hold.')] },
  reference: {
    why: 'Your first time on this page',
    steps: [
      s('catechism', '[data-id="1"]', 'Tap twice to open a question: once to zoom in, once to select.'),
      s('catechism', '[data-id="13"]', 'The change of colour shows where each category begins.'),
      s('catechism', 'search', 'Search by its number, or by any words in the question or answer.'),
    ],
  },
  near: { why: 'You have zoomed in', steps: [s('catechism', 'middle', 'Tap a question to open it, with its answer and scripture references.')] },
  card: {
    why: 'Your first time opening a question',
    steps: [
      s('question', 'verses', 'These are the scripture references for the answer.'),
      s('question', 'hide-answer', 'Use it as a flashcard: hide the answer to test yourself, then tap again to check.'),
    ],
  },
  past: { unless: 'answer-history', why: 'You have answered this before', steps: [s('question', 'answer-history', 'See the answers you gave, and what you missed.')] },

  // Milestones
  show: {
    unless: 'share',
    why: 'You have finished a whole category: {name}',
    steps: [s('home', 'window', 'Your window is worth showing someone.'), s('window', 'share', 'Share from the window page using the icon in the top right')],
  },
  ten: {
    unless: 'history',
    why: 'You have done ten sessions',
    steps: [s('home', 'settings', 'Look back on them to see your history.'), s('settings', 'history', 'Open a session to see your answers, or to practise it again.')],
  },
  month: {
    unless: 'play',
    why: 'You started a month ago',
    steps: [s('home', 'window', 'You can watch your window fill up, from the first pane until today.'), s('window', 'play', 'Press play.')],
  },
  half: {
    unless: 'full-screen',
    why: 'Half your window is filled',
    steps: [s('home', 'window', 'It is worth a closer look.'), s('window', 'full-screen', 'See it on the full screen.')],
  },
  nearly: { why: 'Only {n} to go', steps: [s('home', 'jump-in', 'Jump in to fill the rest of your window.')] },
  allBronze: {
    why: 'You have answered all 107 questions',
    steps: [
      s('home', 'window', 'Every pane is Bronze or better. Your window is full!'),
      s('window', 'share', SHARE),
      s('window', 'medal-bronze', 'Next, aim for Silver: tap here to choose all your Bronzes.'),
    ],
  },
  allSilver: {
    why: 'Not a Bronze in sight',
    steps: [
      s('home', 'window', 'Every pane is Silver or better. You are almost word perfect!'),
      s('window', 'share', SHARE),
      s('window', 'medal-silver', 'Next, go for Gold: tap here to choose all your Silvers.'),
    ],
  },
  allGold: {
    why: 'A true master',
    steps: [
      s('home', 'window', 'Every pane is Gold. You are one of a kind!'),
      s('window', 'share', SHARE),
      s('home', 'jump-in', 'Keep your memory fresh, starting with what you practised longest ago.', '[data-tip="window-back"]'),
    ],
  },

  // Keeping their progress
  carry: {
    why: 'Your progress is on device only',
    steps: [
      s('home', 'settings', 'You can sync your window to your other devices.'),
      s('settings', 'sync', 'To sync progress, get a code and use it on all your devices. Keep the code safe: we cannot replace it.'),
    ],
  },
  syncAgain: {
    why: 'Almost halfway',
    steps: [s('home', 'settings', 'You are learning lots: save your progress by syncing to the server.'), s('settings', 'sync', 'Turn it on here to get your code.')],
  },
  install: { why: 'Catechesis is better in the app', steps: [s('home', null, "Add Catechesis to your home screen, from your browser's menu, to open it like any other app.")] },
} satisfies Record<string, Tip>;

export type TipKey = keyof typeof TIPS;
export type TipWords = Record<string, string | number>;

// --- what has been shown and used ------------------------------------------------

export interface TipStore {
  seen: Partial<Record<TipKey, string>>;
  used: Record<string, true>;
  off?: boolean;
  /** The first-day pop-ups: still to show, or shown. Missing until they have been through the opening or answered something. */
  tour?: 'due' | 'done';
  /** The last session gave up on hearing them. */
  unheard?: boolean;
  /** Sessions in a row finished without touching the screen. */
  handsOff?: number;
}

const STORAGE_KEY = 'catechesis-tips-v1';

export function loadTips(): TipStore {
  const empty: TipStore = { seen: {}, used: {} };
  if (typeof window === 'undefined') return empty;
  try {
    return { ...empty, ...(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<TipStore>) };
  } catch {
    return empty;
  }
}

export function saveTips(patch: Partial<TipStore>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadTips(), ...patch }));
  } catch {
    // storage full or blocked: a tip may show twice
  }
}

export function markUsed(name: string): void {
  const { used } = loadTips();
  if (!used[name]) saveTips({ used: { ...used, [name]: true } });
}

/** What someone who knows the app already has no need to be told. */
const FIRST_TIMES: TipKey[] = ['start', 'startTyped', 'chips', 'window', 'begin', 'categories', 'reference', 'near', 'card'];

export function markKnowsTheApp(now = new Date()): void {
  const at = now.toISOString();
  saveTips({ tour: 'done', seen: { ...Object.fromEntries(FIRST_TIMES.map((k) => [k, at])), ...loadTips().seen } });
}

export function canShow(key: TipKey, store: TipStore): boolean {
  const { unless } = TIPS[key] as Tip;
  return !store.off && !store.seen[key] && !(unless && store.used[unless]);
}

/** A whole window at Gold has also passed the other two, so those never follow it. */
const ALSO: Partial<Record<TipKey, TipKey[]>> = { allGold: ['allSilver', 'allBronze'], allSilver: ['allBronze'], start: ['startTyped'], startTyped: ['start'] };

export function markSeen(key: TipKey, now = new Date()): void {
  const at = now.toISOString();
  saveTips({ seen: { ...loadTips().seen, ...Object.fromEntries([key, ...(ALSO[key] ?? [])].map((k) => [k, at])) } });
}

// --- showing one -----------------------------------------------------------------

/** What components/Tips.tsx does for the rest of the app. */
export interface Presenter {
  /** Shows a tip; `tour` waits for them if they wander off. Resolves once it has gone. */
  show(tip: Tip, words: TipWords, onSeen: () => void, tour?: boolean): Promise<void>;
  /** Presses these one after another, each lit up first, so they see the way to a page. */
  walk(names: string[]): Promise<void>;
}
let presenter: Presenter | null = null;
export const setPresenter = (p: Presenter | null) => void (presenter = p);
export const walk = (names: string[]) => void presenter?.walk(names);

let inSession = 0;
/** A practice session has begun: it has room for two. */
export const newTipSession = () => void (inSession = 0);

const MAX_IN_SESSION = 2;

/** Shows a pop-up if it is allowed one. Resolves once it has gone, or at once if it isn't shown. */
export async function offerTip(key: TipKey, words: TipWords = {}): Promise<void> {
  const tip: Tip = TIPS[key];
  if (!presenter || !canShow(key, loadTips()) || (tip.session && inSession >= MAX_IN_SESSION)) return;
  await presenter.show(tip, words, () => {
    if (tip.session) inSession++;
    markSeen(key);
  });
}

/** The first-day pop-ups. Marked as shown once they end, so a reload part way starts them again. */
export async function showTour(android: boolean): Promise<void> {
  if (!presenter) return;
  await presenter.show({ ...TOUR, steps: TOUR.steps.filter((x) => x.at || android) }, {}, () => {}, true);
  saveTips({ tour: 'done' });
}

// --- which one, on Home -------------------------------------------------------------

const DAY = 86_400_000;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
export const inWords = (n: number) => WORDS[n] ?? String(n);
const ALL = idsForQuestionSet('all');
const CATEGORIES = QUESTION_SETS.filter((q) => q.level === 2);

export interface HomeFacts {
  progress: ProgressState;
  sessions: SessionRecord[];
  settings: Settings;
  store: TipStore;
  synced: boolean;
  /** In a phone's browser rather than installed. */
  inBrowser: boolean;
  micBlocked: boolean;
  now: Date;
  /** 0 to 1: Home's one tip that comes at random. */
  chance: number;
}

const events = (x: SessionRecord) => x.runs.flatMap((r) => r.events);

/** The most useful pop-up for someone arriving on Home, or null. The first that applies wins. */
export function homeTip(f: HomeFacts): [TipKey, TipWords] | null {
  const { progress, sessions, settings, store, now } = f;
  const at = now.getTime();
  const counts = getMarkCounts(progress);
  const lit = counts.bronze + counts.silver + counts.gold;
  const last = sessions[sessions.length - 1];
  const lastEvents = last ? events(last) : [];
  const lastAnswered = new Set(lastEvents.filter((e) => e.kind === 'answer').map((e) => e.q));
  const recent = (n: number) => (sessions.length >= n ? sessions.slice(-n) : []);
  const all = (list: SessionRecord[], test: (x: SessionRecord) => boolean) => list.length > 0 && list.every(test);
  const times = attemptTimes(progress).filter((t) => t > 0);
  const sinceFirst = times.length ? (at - times[0]) / DAY : 0;
  const sinceLast = times.length ? (at - times[times.length - 1]) / DAY : 0;

  const pick = (key: TipKey, when: boolean, words: TipWords = {}): [TipKey, TipWords] | null => (when && canShow(key, store) ? [key, words] : null);

  const lowest = lowestMedal(progress, ALL);
  const stuck = [...lastAnswered].find((q) => {
    const h = progress.questions[q]?.history ?? [];
    return h.length > 1 && h.slice(-2).every((a) => a.level === 'none');
  });
  const slipped = [...lastAnswered].find((q) => questionMark(progress, q) === 'gold' && progress.questions[q].last !== 'gold');
  // Finished in the last session: every question in it answered, one of them for the first time.
  const finished = CATEGORIES.find((c) => {
    const ids = ALL.filter((id) => id >= c.from && id <= c.to);
    return ids.every((id) => progress.questions[id]) && ids.some((id) => lastAnswered.has(id) && progress.questions[id].history?.[0]?.session === last?.id);
  });
  const long = sessions.filter((x) => x.runs[0]?.ids.length > 12).slice(-2);
  const days = new Set(sessions.map((x) => x.startedAt.slice(0, 10)));
  const weeks = Math.floor(sinceLast / 7);

  return (
    pick('allGold', lowest === 'gold') ??
    pick('allSilver', lowest === 'silver') ??
    pick('allBronze', lowest === 'bronze') ??
    pick('mic', !!store.unheard && !f.micBlocked) ??
    // A few either side of 15, as a session can pass it.
    pick('nearly', ALL.length - lit <= 15 && ALL.length - lit >= 8, { n: ALL.length - lit }) ??
    pick('show', !!finished, { name: finished?.label ?? '' }) ??
    pick('half', lit >= 54 && lit < 65) ??
    pick('stuck', !!stuck, { q: stuck ?? 0 }) ??
    pick('slipped', !!slipped, { q: slipped ?? 0 }) ??
    pick('skipped', lastEvents.filter((e) => e.kind === 'skip').length >= 3) ??
    pick('away', weeks >= 2, { weeks: weeks > 8 ? 'a few' : inWords(weeks) }) ??
    pick('resume', recommendJumpIn(progress, sessions, now).kind === 'resume') ??
    pick('long', long.length === 2 && long[1] === last && long.every((x) => !x.runs[x.runs.length - 1].completed)) ??
    pick('carry', sinceFirst >= 7 && !f.synced) ??
    pick('syncAgain', lit >= 50 && lit < 54 && !f.synced && !!store.seen.carry) ??
    pick('month', sinceFirst >= 30 && sinceFirst < 60 && lit >= 20) ??
    pick('ten', sessions.length >= 10 && sessions.length < 13) ??
    pick('choose', all(recent(5), (x) => x.from === 'jump-in') && !sessions.some((x) => x.from === 'categories')) ??
    pick('jump', all(recent(5), (x) => x.from === 'categories') && !sessions.some((x) => x.from === 'jump-in')) ??
    pick(
      'typing',
      settings.answerStyle === 'type' && !f.micBlocked && all(recent(3), (x) => events(x).some((e) => e.kind === 'answer') && events(x).every((e) => e.kind !== 'answer' || !!e.box))
    ) ??
    pick('ears', (store.handsOff ?? 0) >= 3 && !settings.separateFeedback) ??
    pick('install', f.inBrowser && days.size >= 3) ??
    pick('grades', counts.silver + counts.bronze > 0 && sessions.length > 0 && f.chance < 0.25)
  );
}

// --- which one, on a result ------------------------------------------------------------

export interface ResultFacts {
  progress: ProgressState;
  sessions: SessionRecord[];
  settings: Settings;
  store: TipStore;
  /** Answers in a row that a silence submitted with their last words missing. */
  cutOff: number;
  /** Results paused in this session. */
  pauses: number;
}

/** The pop-up for the result just given (the newest answer in `sessions`), or null. */
export function resultTip(f: ResultFacts): TipKey | null {
  const { progress, sessions, settings, store } = f;
  // Every answer, oldest first, with what was done to its result.
  const answers: { q: number; level: 'none' | 'bronze' | 'silver' | 'gold'; run: object; early: boolean; again: boolean }[] = [];
  for (const run of sessions.flatMap((x) => x.runs))
    for (const e of run.events) {
      const a = answers[answers.length - 1];
      if (e.kind === 'answer') answers.push({ q: e.q, level: e.level, run, early: false, again: false });
      else if (a && a.run === run && a.q === e.q && e.kind === 'cut-short') a.early = true;
      else if (a && a.run === run && a.q === e.q && e.kind === 'retry') a.again = true;
    }
  const now = answers[answers.length - 1];
  if (!now) return null;
  const before = answers[answers.length - 2];
  const run = (n: number) => (answers.length >= n ? answers.slice(-n) : []);
  const waits = settings.nextWait !== 'never' && settings.nextWait !== '0';
  const shown = settings.feedbackLevel !== 'none';
  // Words marked red both times this question was last answered.
  const red = (progress.questions[now.q]?.history ?? []).slice(-2).map((h) => (h.chips ?? []).filter(([op]) => op === 1).map(([, w]) => w.toLowerCase()));
  const again = { silver: 'retry', bronze: 'retryBronze', none: 'retryNone', gold: null }[now.level] as TipKey | null;

  const pick = (key: TipKey | null, when: boolean) => (key && when && canShow(key, store) ? key : null);
  return (
    pick('chips', shown && sessions.length <= 3) ??
    pick('cut', f.cutOff >= 2 && settings.listenWait !== 'forever') ??
    pick('flag', shown && red.length === 2 && red[0].some((w) => red[1].includes(w))) ??
    pick('hurry', waits && answers.length > 5 && answers.slice(-6, -1).every((a) => a.early)) ??
    pick('linger', settings.nextWait !== 'never' && f.pauses >= 3) ??
    pick('hold', shown && waits && !!before && before.run === now.run && LEVEL_RANK[before.level] < LEVEL_RANK.gold && !before.early && !before.again) ??
    pick('own', settings.feedbackLevel === 'full' && run(3).length === 3 && run(3).every((a) => a.level === 'bronze')) ??
    pick('golds', settings.feedbackLevel === 'full' && run(5).length === 5 && run(5).every((a) => a.level === 'gold')) ??
    pick(again, true)
  );
}

/** A silence submitted this answer with at least its last two words missing. */
export const endMissing = (diffs: { op: number }[]) => diffs.length > 2 && diffs.slice(-2).every((d) => d.op === -1);
