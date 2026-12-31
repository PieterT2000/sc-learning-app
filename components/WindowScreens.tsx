'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, Maximize2, Pause, Play, Share, Trophy } from 'lucide-react';
import {
  bestWindowAt,
  getAllQuestions,
  goingSoon,
  gradesLost,
  loadProgress,
  MARK_LABELS,
  progressAt,
  questionMark,
  replayMs,
  windowTimes,
  type Mark,
  type ProgressState,
} from '@/lib/progressStore';
import { recommendJumpIn, type JumpIn } from '@/lib/jumpIn';
import { areasTitle, idsForQuestionSet, QUESTION_SETS, questionSetById, wholeAreas } from '@/lib/questionSets';
import { loadSessions } from '@/lib/sessionStore';
import { SYNCED_EVENT } from '@/lib/sync';
import { startFromButton } from '@/lib/startFromButton';
import { endDrag, moveDrag, startDrag } from '@/lib/windowGlass';
import { MARK_ORDER, MARK_STYLE } from './markStyles';
import { Tap } from './Tap';
import { BUILD_DELAY_MS, BUILD_MS, RoseWindow } from './RoseWindow';
import { Leaderboard } from './Leaderboard';
import { ProfileTab } from './ProfileTab';
import { ShareSheet } from './ShareSheet';
import { WindowFullScreen } from './WindowFullScreen';
import { StartBar } from './StartBar';
import { markUsed, offerTip } from '@/lib/tips';
import { useWide } from '@/lib/useWide';
import { keepAbovePopup, POPUP_ROOM, QuestionPlaceholder, QuestionPopup } from './QuestionPopup';

/**
 * Home (design/home/home-v2.html) and the window's page
 * (design/window/page-final.html) share one window: tapping it on Home grows
 * it into place at the top of its page, a little larger so its panes are easier
 * to pick, and ‹ takes it back. On Home the window only opens the page. On its page, tap or drag across questions, tap
 * the inner half of a petal or a category title for a category, a piece of a petal's outer half for a section, the centre for the whole
 * catechism, a gap to clear; dragging from a pane or a piece of a petal round the window picks everything it
 * passes. Start rises while anything is picked. ▶ replays
 * the window's history, grades won and gone; the trophy swaps the window for the best it has ever been; and the last button
 * shows the window full screen (WindowFullScreen.tsx). A medal in the small panel picks (or unpicks) every question with that medal.
 * Under the window are tabs: Questions (the medals and the list), Profile (ProfileTab.tsx) and Leaderboard (Leaderboard.tsx); picking
 * anything on the window goes to Questions, where what is picked shows.
 *
 * Grades go with time (lib/progressStore.ts). When the app is opened, Home shows the window as it was last seen here and
 * then lets the panes whose grades have gone since go clear, one by one.
 */

const TOTAL = 107;
// Home is never taller than the visible screen (less the page's padding), so its buttons never need a scroll.
const HOME_ROOT =
  'flex max-h-[calc(100dvh-5rem-var(--bar))] flex-col items-center lg:grid lg:h-[calc(100dvh-5rem-var(--bar))] lg:max-h-none lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[1fr_auto_auto_auto_auto_1fr] lg:items-stretch lg:gap-x-20';
// On a wide screen: the window on the left, the title and buttons beside it.
const HOME_RIGHT = 'lg:col-start-2';
// On Home the window's box is 300px tall but is the one thing that gives way on a short
// screen; the window is the largest square that fits in it.
const HOME_WINDOW_BOX =
  'flex h-[300px] min-h-0 w-full justify-center [container-type:size] lg:col-start-1 lg:row-span-6 lg:row-start-1 lg:h-auto lg:max-h-[720px] lg:items-center lg:self-center lg:[aspect-ratio:1]';
const HOME_SIZE = 'min(100cqw, 100cqh)';
// The window on its own page: nearly the width of the screen, a little larger than on Home.
// On a wide screen its size is worked out from the screen (app/globals.css).
const OPEN_SIZE = 'var(--open-size)';
// Keeps the card of picked questions clear of the window above it, on all but very short screens.
const POPUP_MAX_HEIGHT = 'var(--window-popup-max)';
const DIVISIONS = QUESTION_SETS.filter((s) => s.level === 1);
const CATEGORIES = QUESTION_SETS.filter((s) => s.level === 2);
const QUESTIONS = getAllQuestions();
const link = 'cursor-pointer border-0 bg-transparent p-0 text-lg text-muted active:text-accent mouse:hover:text-ink mouse:hover:underline underline-offset-4';
const range = (from: number, to: number) => `Q${from}–${to}`;

const longDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** "12 of 107 answered · 5 gold", or how to begin. */
function homeTally(p: ProgressState) {
  const marks = QUESTIONS.map((q) => questionMark(p, q.id));
  const answered = marks.filter((m) => m !== 'new').length;
  const gold = marks.filter((m) => m === 'gold').length;
  return answered ? `${answered} of ${TOTAL} answered · ${gold} gold` : 'Start with Jump in, or pick a category';
}

// Said after the count on the picked medal in the medal panel: "3 gold", "100 unanswered".
const MARK_WORDS: Record<Mark, string> = { gold: 'gold', silver: 'silver', bronze: 'bronze', none: 'ungraded', new: 'unanswered' };

const TABS = { questions: 'Questions', profile: 'Profile', leaderboard: 'Leaderboard' };

// ponytail: hold time to start picking several; tune if it feels slow or fast.
export const HOLD_MS = 600;

/** A run of questions: one question, or the questions of a petal's category or section. */
interface Span {
  from: number;
  to: number;
}
const mid = (s: Span) => (s.from + s.to) / 2;
const sameSpan = (a: Span, b: Span) => a.from === b.from && a.to === b.to;

interface Drag {
  /** Where the press started, and where the finger is now. */
  a: Span;
  b: Span;
  /** The press started on a petal: a tap there picks the category or section, not a question. */
  petal: boolean;
  /** What was pressed: a tile, a pane of the window, or a piece of a petal. */
  el: Element;
  /** Picking several: after a hold, or once the finger reaches another question. */
  multi: boolean;
  /** This question was the only one picked: a tap unpicks it. */
  only: boolean;
  on: boolean;
  base: Set<number>;
  /** How far the finger has gone from the middle of `a` to the middle of `b`, in questions, signed. Round the window it counts on past Q107 to Q1. */
  turn: number;
  /** The middle of what the finger was last over. */
  last: number;
  x: number;
  y: number;
  /** Where the press started. */
  x0: number;
  y0: number;
  speed: number;
  timer?: ReturnType<typeof setInterval>;
  hold?: ReturnType<typeof setTimeout>;
}

/** Everything from the near end of where the press started to the far end of where the finger is, the way the
 * finger went, picked or unpicked; it wraps round past Q107. */
function rangeOf(d: Pick<Drag, 'a' | 'b' | 'turn' | 'on' | 'base'>): Set<number> {
  const { a, b, turn } = d;
  const [start, n] =
    turn >= 0 ? [a.from, turn + (b.to - mid(b)) + (mid(a) - a.from)] : [a.to, turn - (mid(b) - b.from) - (a.to - mid(a))];
  const next = new Set(d.base);
  const step = Math.sign(n);
  for (let k = 0; k <= Math.min(Math.abs(n), TOTAL - 1); k++) {
    const i = ((((start - 1 + step * k) % TOTAL) + TOTAL) % TOTAL) + 1;
    d.on ? next.add(i) : next.delete(i);
  }
  return next;
}

/** Moves the finger onto `b`. In the list, `turn` is just the distance from the start; round the window,
 * it adds the shorter way round from the last piece, so dragging past Q107 carries on to Q1. */
function stepTo(d: Pick<Drag, 'a' | 'b' | 'turn' | 'last'>, b: Span, ring: boolean) {
  const q = mid(b);
  d.turn = ring ? d.turn + ((((q - d.last) % TOTAL) + TOTAL + (TOTAL >> 1)) % TOTAL) - (TOTAL >> 1) : q - mid(d.a);
  d.last = q;
  d.b = b;
}

/** The question, or the petal's category or section, an element stands for; not the centre or a category title. */
function spanOf(el: Element | null | undefined): Span | null {
  const q = el?.closest<HTMLElement | SVGElement>('[data-q]')?.dataset.q;
  if (q) return { from: Number(q), to: Number(q) };
  const id = el?.closest<SVGElement>('svg [data-set]')?.dataset.set;
  return id && id !== 'all' ? questionSetById(id) : null;
}

// Whether Home has played its opening since the app opened.
let introPlayed = false;
// When Home last showed the window on this device (ms), to tell which grades have gone since.
export const SEEN_KEY = 'catechesis-window-seen-v1';
function windowSeen(): number | null {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || null;
  } catch {
    return null; // blocked storage
  }
}
function markWindowSeen(t: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(t));
  } catch {
    // blocked storage: losses aren't shown going, only gone
  }
}

// Home is showing grades go, and will explain it (the `gone` pop-up): no other pop-up meanwhile.
let losing = false;
export const panesGoing = () => losing;

const grades = (n: number) => (n === 1 ? '1 grade' : `${n} grades`);
/** "25 grades have disappeared", also where a lower grade still shows. */
const lostLine = (n: number) => `${grades(n)} ${n === 1 ? 'has' : 'have'} disappeared`;

// The progress the window last showed, so Home can light up a session's panes from where they were.
let lastSeen: ProgressState | null = null;

export function WindowScreens({
  mode,
  onOpenWindow,
  onBack,
  onStart,
  onStartQuestions,
  onOpenCategories,
  onOpenCatechism,
  onOpenSettings,
  onOpenSync,
  glint,
  landing = false,
  onOpenQuestion,
}: {
  mode: 'home' | 'window';
  /** Back from the review page: Home builds in and lights up these questions' panes. */
  glint?: number[] | null;
  /** The opening's window is on its way here (components/Opening.tsx): Home comes in round it, and its own stays hidden until then. */
  landing?: boolean;
  onOpenWindow: () => void;
  onBack: () => void;
  /** Home's Jump in, given what it recommended and where its button shrank to (not given with reduced motion). */
  onStart: (jump: JumpIn | null, from?: DOMRect) => void;
  /** The window page's Start, titled as the button names the questions. */
  onStartQuestions: (title: string, ids: number[], from?: DOMRect) => void;
  onOpenCategories: () => void;
  onOpenCatechism: () => void;
  onOpenSettings: () => void;
  /** Opens Sync across devices, in Settings. */
  onOpenSync: () => void;
  /** The Catechism page, opened at this question. */
  onOpenQuestion: (id: number) => void;
}) {
  const home = mode === 'home';
  const wide = useWide();
  const [progress, setProgress] = useState<ProgressState | null>(null);
  // What Jump in will start, worked out from progress and the sessions kept beside it.
  const [jump, setJump] = useState<JumpIn | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [set, setSet] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [replay, setReplay] = useState<ProgressState | null>(null);
  const [hist, setHist] = useState('');
  // Showing the best window instead of today's.
  const [bestOn, setBestOn] = useState(false);
  // The questions whose grades Home has just shown going.
  const [gone, setGone] = useState<number[]>([]);
  // The pause before a replay, then its steps (clearInterval clears either).
  const playTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const taps = useRef(0);
  const drag = useRef<Drag | null>(null);
  // A press on a question already picked it; the click that follows must not clear it.
  const pressed = useRef(false);
  // The last question pressed without Shift: Shift-click picks everything from it.
  const anchor = useRef<number | null>(null);
  // After a hold, taps add or remove questions instead of picking just one, until nothing is picked.
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  pickingRef.current = picking;
  // A finger is holding or dragging across questions: the card and Start stay out of its way until it lifts.
  const [selecting, setSelecting] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  // Where the window was just before switching screens; the fade only plays after a switch.
  const fromRect = useRef<DOMRect | null>(null);
  const [switched, setSwitched] = useState(false);
  const [sharing, setSharing] = useState(false);
  // The medal last tapped in the medal panel: only it says its word, so the panel stays narrow.
  const [lastMark, setLastMark] = useState<Mark | null>(null);
  const closeShare = useCallback(() => setSharing(false), []);
  const [tab, setTab] = useState<keyof typeof TABS>('questions');
  const [full, setFull] = useState(false);
  const closeFull = useCallback(() => setFull(false), []);
  // The first Home after the app opens: the title and the sky fade in, the window builds itself over the sky, then the rest fades in.
  const [intro] = useState(() => home && !introPlayed && !glint && !landing);
  useEffect(() => {
    introPlayed = true;
  }, []);
  const introSky = intro ? 'motion-safe:animate-intro-fade' : '';
  const homeTitle = (
    <div key="home-title" className={`mb-[18px] text-center ${HOME_RIGHT} lg:row-start-2 lg:mb-8 ${switched ? 'animate-drop' : intro ? 'motion-safe:animate-intro-drop' : ''}`}>
      <h1 className="mb-1 text-[38px] font-medium tracking-[0.5px] text-ink lg:mb-2 lg:text-5xl">Catechesis</h1>
      <p className="text-sm text-muted lg:text-base">Learn the Westminster Shorter Catechism</p>
      {/* On a wide screen, where there's room: how far you've got. */}
      {/* Its room is kept while progress loads, so the title doesn't shift when it arrives. */}
      <p className="mt-4 hidden text-[15px] text-ink lg:block">{progress ? homeTally(progress) : '\u00a0'}</p>
    </div>
  );
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!intro || !progress || !root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The title and the window fade in by CSS (homeTitle, introSky); the window builds itself, then the rest rises.
    const rest = [...root.children].slice(2);
    const made = [
      ...rest.map((el, i) =>
        el.animate([{ opacity: 0, transform: 'translateY(14px)' }, {}], {
          duration: 600,
          delay: BUILD_DELAY_MS + BUILD_MS + i * 150,
          easing: 'cubic-bezier(.45,0,.2,1)',
          fill: 'backwards',
        })
      ),
    ];
    return () => made.forEach((a) => a.cancel());
    // Only on the first frame Home is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress === null]);

  // From the opening: the title comes down and the rest rises as the window glides in between them.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!landing || !progress || !root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    [...root.children].forEach((el, i) => {
      if (i !== 1) el.animate([{ opacity: 0, transform: `translateY(${i ? 24 : -20}px)` }, {}], { duration: 450, delay: 80 + i * 60, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
    // Only on the first frame Home is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress === null]);

  // localStorage is client-only; read after mount, and again when a sync brings in progress from another device.
  useEffect(() => {
    const read = () => {
      const loaded = loadProgress();
      setProgress(loaded);
      setJump(recommendJumpIn(loaded, loadSessions()));
    };
    read();
    window.addEventListener(SYNCED_EVENT, read);
    return () => {
      window.removeEventListener(SYNCED_EVENT, read);
      clearInterval(playTimer.current);
    };
  }, []);

  // Back from the review page: the title fades in, the window grows into place, the
  // panes of the questions just answered light up in order, then the buttons rise.
  const glintIds = useRef(glint);
  // Read as Home first renders, before the effect below records the new progress.
  const [seenBefore] = useState(() => lastSeen);
  useEffect(() => {
    if (progress) lastSeen = progress;
  }, [progress]);
  useLayoutEffect(() => {
    const ids = glintIds.current;
    const root = rootRef.current;
    const win = winRef.current;
    if (!ids || !progress || !root || !win || !home) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ease = 'cubic-bezier(.45,0,.2,1)';
    const made: Animation[] = [];
    const run = (el: Element, frames: Keyframe[], duration: number, delay: number, easing = ease) =>
      made.push(el.animate(frames, { duration, delay, easing, fill: 'backwards' }));
    const [title, , ...rest] = [...root.children];
    run(title, [{ opacity: 0 }, {}], 300, 0);
    run(win, [{ opacity: 0, transform: 'scale(.9)' }, {}], 480, 60, 'cubic-bezier(.3,1.3,.5,1)');
    const panes = ids
      .map((id) => win.querySelector(`path[data-q="${id}"]`))
      .filter((el): el is SVGPathElement => !!el);
    const step = Math.min(70, 900 / panes.length);
    const PANES_AT = 750; // once the window has grown into place
    // The glass starts as it was before the session, and each pane takes its new colour as its flash peaks.
    const timers: ReturnType<typeof setTimeout>[] = [];
    const before = seenBefore;
    if (before) {
      const shownNow = { ...progress, questions: { ...progress.questions } };
      for (const id of ids) {
        if (before.questions[id]) shownNow.questions[id] = before.questions[id];
        else delete shownNow.questions[id];
      }
      setReplay(shownNow);
      ids.forEach((id, i) =>
        timers.push(setTimeout(() => setReplay((r) => r && { ...r, questions: { ...r.questions, [id]: progress.questions[id] } }), PANES_AT + i * step + 280))
      );
      timers.push(setTimeout(() => setReplay(null), PANES_AT + ids.length * step + 280));
    }
    panes.forEach((el, i) => {
      el.style.transformBox = 'fill-box'; // swell from the pane's own centre
      el.style.transformOrigin = 'center';
      // The pane is a clear shape over the glass: it flashes white as it swells.
      run(el, [
        { fillOpacity: 0, transform: 'scale(1)' },
        { fillOpacity: 0.75, transform: 'scale(1.7)', offset: 0.4 },
        { fillOpacity: 0, transform: 'scale(1)' },
      ], 700, PANES_AT + i * step);
    });
    rest.forEach((el, i) => run(el, [{ opacity: 0, transform: 'translateY(14px)' }, {}], 380, 260 + i * 70));
    return () => {
      made.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
      setReplay(null);
    };
    // Only on the first frame Home is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress === null]);

  // As the app opens, or comes back to the front: grades that have gone since Home was last on screen go now, one by one.
  const loaded = progress !== null;
  useEffect(() => {
    if (!home || !loaded) return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let made: Animation[] = [];
    const stop = () => {
      timers.forEach(clearTimeout);
      made.forEach((a) => a.cancel());
      if (timers.length) setReplay(null);
      timers = [];
      made = [];
      losing = false;
    };
    const check = (wait: number) => {
      const now = Date.now();
      const seen = windowSeen();
      const p = loadProgress();
      const ids = seen === null ? [] : gradesLost(p, seen, now);
      const win = winRef.current;
      if (!ids.length || !win) return markWindowSeen(now);
      stop();
      losing = true;
      const explain = (after: number) =>
        timers.push(
          setTimeout(() => {
            void offerTip('gone', { what: lostLine(ids.length) });
            losing = false;
          }, after)
        );
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        markWindowSeen(now);
        explain(wait);
        return setGone(ids);
      }
      const before = progressAt(p, seen!).questions;
      setReplay({ ...p, questions: { ...p.questions, ...Object.fromEntries(ids.map((id) => [id, before[id]])) } });
      const step = Math.min(180, 3000 / ids.length);
      timers.push(
        setTimeout(() => {
          markWindowSeen(now);
          setGone(ids);
        }, wait)
      );
      ids.forEach((id, i) => {
        const el = win.querySelector<SVGPathElement>(`path[data-q="${id}"]`);
        if (el) {
          el.style.transformBox = 'fill-box';
          el.style.transformOrigin = 'center';
          // A clear shape over the pane whitens, the pane goes under it, and it shrinks away.
          made.push(
            el.animate(
              [
                { fillOpacity: 0, transform: 'scale(1)' },
                { fillOpacity: 0.85, transform: 'scale(1.15)', offset: 0.4 },
                { fillOpacity: 0, transform: 'scale(.3)' },
              ],
              { duration: 900, delay: wait + i * step, easing: 'ease-in-out' }
            )
          );
        }
        timers.push(
          setTimeout(() => setReplay((r) => r && { ...r, questions: { ...r.questions, [id]: p.questions[id] } }), wait + i * step + 360)
        );
      });
      timers.push(setTimeout(() => setReplay(null), wait + ids.length * step + 400));
      explain(wait + ids.length * step + 900);
    };
    // After the window has built itself, or has lit up the answers just given.
    check(glintIds.current ? 3000 : intro ? BUILD_DELAY_MS + BUILD_MS + 500 : 400);
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      const p = loadProgress();
      setProgress(p);
      setJump(recommendJumpIn(p, loadSessions()));
      check(400);
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      stop();
    };
  }, [home, loaded, intro]);

  // The window glides and grows (or shrinks) from where it was to where it now sits.
  useLayoutEffect(() => {
    const from = fromRect.current;
    const el = winRef.current;
    fromRect.current = null;
    if (!from || !el) return;
    window.scrollTo(0, 0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = el.getBoundingClientRect();
    el.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
        },
        { transformOrigin: 'top left', transform: 'none' },
      ],
      { duration: 550, easing: 'cubic-bezier(.45,0,.2,1)' }
    );
  }, [mode]);

  // A finger dragged on the screen tilts the window. A drag is not a tap, so it doesn't press the
  // window or a button. On Home the page can't scroll or pull to refresh meanwhile. On the window's
  // page a drag across the window picks questions instead, and a finger off the window still scrolls the page.
  useEffect(() => {
    let dragged = false;
    const move = (e: PointerEvent) => {
      if (moveDrag(e.clientX, e.clientY)) dragged = true;
    };
    const up = () => {
      endDrag();
      window.removeEventListener('pointermove', move);
      setTimeout(() => (dragged = false)); // after the click that follows, if any
    };
    const down = (e: PointerEvent) => {
      dragged = false;
      // Full screen handles its own drags.
      if (!home && (e.target as Element).closest('[data-q], [data-set], button, [data-full]')) return;
      startDrag(e.clientX, e.clientY);
      window.addEventListener('pointermove', move);
    };
    const click = (e: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const html = document.documentElement;
    if (home) html.style.touchAction = 'none';
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('click', click, true);
    return () => {
      html.style.touchAction = '';
      up();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('click', click, true);
    };
  }, [home]);

  // A tap picks just that question (or unpicks it). Holding, Ctrl, or dragging onto
  // another question or petal, picks several: everything between where it started and
  // the finger, in question order (round the window, the way the finger went). Holding near the top or bottom edge scrolls.
  useEffect(() => {
    const at = (x: number, y: number) => {
      const d = drag.current!;
      const el = document.elementFromPoint(x, y);
      const b = rootRef.current?.contains(el) ? spanOf(el) : null;
      if (!b || (!d.multi && sameSpan(b, d.a))) return;
      d.multi = true;
      pressed.current = true; // the click that follows is the end of a drag, not a tap on a petal
      stepTo(d, b, el instanceof SVGElement);
      setSet(null);
      setSel(rangeOf(d));
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      d.x = e.clientX;
      d.y = e.clientY;
      // Past a tap's wobble, so a plain tap doesn't make the card blink.
      if (d.multi || Math.hypot(d.x - d.x0, d.y - d.y0) > 8) setSelecting(true);
      at(d.x, d.y);
      if (!d.multi) return;
      d.speed = d.y > window.innerHeight - 120 ? 12 : d.y < 60 ? -12 : 0;
      if (d.speed && !d.timer)
        d.timer = setInterval(() => {
          if (!drag.current?.speed) return;
          window.scrollBy(0, drag.current.speed);
          at(drag.current.x, drag.current.y);
        }, 16);
    };
    const end = (tapped: boolean) => {
      const d = drag.current;
      if (!d) return;
      clearInterval(d.timer);
      clearTimeout(d.hold);
      drag.current = null;
      setSelecting(false);
      // The question under the finger at the end, or else what it started on.
      keepAbovePopup(
        document.elementFromPoint(d.x, d.y)?.closest('[data-q]') ?? d.el,
      );
      if (!tapped || d.multi || d.petal) return;
      setSet(null);
      if (pickingRef.current) setSel(rangeOf(d));
      else {
        setSel(d.only ? new Set() : new Set([d.a.from]));
        // Panes tapped one at a time, without starting: they may want several.
        if (++taps.current === 3) void offerTip('several');
      }
    };
    const up = () => end(true);
    const cancel = () => end(false);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);

  useEffect(() => {
    if (sel.size === 0) setPicking(false);
    else setTab('questions');
  }, [sel]);

  // Something is picked: a word on Start, once it has risen.
  useEffect(() => {
    if (home || !sel.size || selecting) return;
    const timer = setTimeout(() => void offerTip('begin', { it: sel.size > 1 ? 'these questions' : 'this question' }), 350);
    return () => clearTimeout(timer);
  }, [home, sel, selecting]);

  const clear = () => {
    setSet(null);
    setSel(new Set());
  };

  const stopReplay = () => {
    clearInterval(playTimer.current);
    playTimer.current = undefined;
    setReplay(null);
    setHist('');
  };

  // Notes where the window is, then switches screen.
  const switchTo = (go: () => void) => {
    fromRect.current = winRef.current?.getBoundingClientRect() ?? null;
    setSwitched(true);
    go();
  };
  const back = () =>
    switchTo(() => {
      stopReplay();
      setBestOn(false);
      clear();
      setTab('questions');
      setRot(0);
      onBack();
    });

  const bestAt = useMemo(() => (progress ? bestWindowAt(progress) : null), [progress]);
  const best = useMemo(() => (progress && bestOn && bestAt !== null ? progressAt(progress, bestAt) : null), [progress, bestOn, bestAt]);
  const going = useMemo(() => (progress ? goingSoon(progress) : []), [progress]);

  // Until progress is read (and in the server's HTML, so a slow connection shows something at once):
  // Home's title, and room for the window and the buttons. The same elements as below, so the title carries
  // on as it is and the rest fades in when it arrives.
  if (!progress)
    return home ? (
      <>
        <div ref={rootRef} className={HOME_ROOT}>
          {homeTitle}
          <div key="window" className={HOME_WINDOW_BOX}>
            <div ref={winRef} />
          </div>
          {/* Hidden, but holding their room, so nothing moves when they appear. */}
          <HomeLinks
            key="home-links"
            fade="invisible"
            jump={jump}
            onStart={onStart}
            onOpenCategories={onOpenCategories}
            onOpenCatechism={onOpenCatechism}
            onOpenSettings={onOpenSettings}
          />
        </div>
      </>
    ) : null;
  // The window to look at when nothing is playing: today's, or the best.
  const viewed = best ?? progress;
  const shown = replay ?? viewed;
  // The line under the window: the replay's date and count, or the best window's.
  const caption =
    hist || (best ? `Best window · ${longDate(bestAt!)} · ${QUESTIONS.filter((q) => questionMark(best, q.id) !== 'new').length} of ${TOTAL}` : '');
  const toggleBest = () => {
    stopReplay();
    setBestOn((on) => !on);
  };
  // On the window's page: grades that have just gone, or are about to. A tap picks their questions, to practise them.
  const about = gone.length ? gone : going;
  const note = about.length > 0 && !caption && (
    <button
      onClick={() => {
        setSet(null);
        setSel(new Set(about));
      }}
      className="press-tint cursor-pointer rounded-md border-0 bg-transparent p-0 text-[13px] font-semibold leading-[18px] text-ink underline underline-offset-[3px]"
    >
      {gone.length ? lostLine(gone.length) : `${grades(going.length)} will disappear next week`}
    </button>
  );

  const pointerDown = (e: React.PointerEvent) => {
    const a = spanOf(e.target as Element);
    const petal = !(e.target as Element).closest('[data-q]');
    pressed.current = !!a && !petal;
    if (!a) return;
    e.preventDefault();
    const q = a.from;
    // Picking several adds to what's picked, or unpicks if it starts on a picked question; it drops a picked category.
    const base = set ? new Set<number>() : new Set(sel);
    const d: Drag = {
      a,
      b: a,
      petal,
      el: e.target as Element,
      multi: false,
      only: !set && sel.size === 1 && sel.has(q),
      on: !base.has(q),
      base,
      turn: 0,
      last: mid(a),
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      speed: 0,
    };
    drag.current = d;
    if (petal) return;
    // Shift adds everything from the last question pressed; Ctrl (or Cmd) adds or removes this one.
    if (e.shiftKey && anchor.current !== null) {
      d.a = { from: anchor.current, to: anchor.current };
      d.turn = q - anchor.current;
      d.on = true;
    } else anchor.current = q;
    if (e.ctrlKey || e.shiftKey || e.metaKey) {
      d.multi = true;
      setSet(null);
      setSel(rangeOf(d));
    }
    d.hold = setTimeout(() => {
      if (drag.current !== d || d.multi) return;
      d.multi = true;
      markUsed('several');
      setPicking(true);
      setSelecting(true);
      navigator.vibrate?.(10);
      setSet(null);
      setSel(rangeOf(d));
    }, HOLD_MS);
  };

  // From the keyboard, Space or Enter adds or removes a question, as Ctrl-click does; with Shift, everything from the last one.
  const keyPick = (q: number, shift: boolean) => {
    const next = set ? new Set<number>() : new Set(sel);
    if (shift && anchor.current !== null)
      for (let i = Math.min(anchor.current, q); i <= Math.max(anchor.current, q); i++) next.add(i);
    else next.has(q) ? next.delete(q) : next.add(q);
    anchor.current = q;
    setSet(null);
    setSel(next);
  };

  // Spins the window, the shortest way round, to put the set at the top.
  const pickSet = (id: string) => {
    if (set === id) return clear();
    setPicking(false);
    const s = questionSetById(id);
    setSet(id);
    setSel(new Set(idsForQuestionSet(id)));
    const target = id === 'all' ? 0 : -(((s.from - 1 + s.to) / 2) * 360) / TOTAL;
    setRot((r) => r + ((((target - r) % 360) + 540) % 360) - 180);
  };

  const click = (e: React.MouseEvent) => {
    if (pressed.current) {
      pressed.current = false;
      return;
    }
    const t = e.target as Element;
    // A category, petal or button (a medal, say): keep it clear of the card.
    const s = t.closest<HTMLElement | SVGElement>('[data-set], button');
    if (!s) return clear();
    keepAbovePopup(s);
    if (s.dataset.set) pickSet(s.dataset.set);
  };

  const play = () => {
    if (playTimer.current) return stopReplay();
    setBestOn(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // Attempts come in, and grades go, evenly, in date order, so a busy day doesn't flash by and a quiet month doesn't stall.
    const times = windowTimes(progress);
    const medals = Object.values(progress.questions).filter((q) => q.best !== 'none').length;
    const duration = replayMs(medals);
    // Progress kept from the first version has no dates (time 0): it shows under the earliest date known.
    const known = times.find((t) => t > 0);
    const date = (t: number) => {
      const at = t > 0 ? t : known;
      return at ? `${longDate(at)} · ` : '';
    };
    setReplay({ ...progress, questions: {} });
    setHist(times.length ? `${date(times[0])}0 of ${TOTAL}` : '');
    // A moment on the empty window before it fills.
    playTimer.current = setTimeout(() => {
      const begun = performance.now();
      playTimer.current = setInterval(() => {
        const done = Math.min(1, (performance.now() - begun) / duration);
        const cutT = times[Math.ceil(done * times.length) - 1] ?? -Infinity;
        const then = progressAt(progress, cutT);
        setReplay(then);
        if (cutT > -Infinity) setHist(`${date(cutT)}${QUESTIONS.filter((q) => questionMark(then, q.id) !== 'new').length} of ${TOTAL}`);
        if (done >= 1) {
          clearInterval(playTimer.current);
          playTimer.current = undefined;
          setReplay(null);
          setHist('Today');
          setTimeout(() => setHist((h) => (h === 'Today' ? '' : h)), 1500);
        }
      }, 45);
    }, 700);
  };

  const ids = [...sel].sort((a, b) => a - b);
  const byMark = (m: Mark) => QUESTIONS.filter((q) => questionMark(viewed, q.id) === m).map((q) => q.id);
  // Adds this medal's questions to what's picked, or removes them if they're all picked already.
  const pickMark = (m: Mark) => {
    const qs = byMark(m);
    const all = qs.every((q) => sel.has(q));
    const next = set ? new Set<number>() : new Set(sel);
    qs.forEach((q) => (all && !set ? next.delete(q) : next.add(q)));
    setSet(null);
    setSel(next);
    setLastMark(m);
  };
  const picked = set ? questionSetById(set) : null;
  // Questions picked one by one that make up whole areas are named after them, as if the areas were picked.
  const areas = picked ? [picked] : ids.length > 1 ? wholeAreas(ids) : null;
  const named = areas && (areas[0].id === 'all' ? 'The whole catechism' : areasTitle(areas));
  const startLabel = named ?? (ids.length === 1 ? `Question ${ids[0]}` : `${ids.length} questions`);
  const startSub = areas?.length === 1
    ? `${ids.length} questions · ${range(areas[0].from, areas[0].to)}`
    : ids.length === 1
      ? QUESTIONS.find((q) => q.id === ids[0])?.question
      : ids.map((q) => `Q${q}`).join(', ');
  // The card of picked questions and Start: floating over the page on a phone; on a wide screen, beside the list and under the window.
  const popup = (inline: boolean) => (
    <QuestionPopup
      ids={ids}
      progress={progress}
      onOpen={onOpenQuestion}
      onClear={clear}
      // In its own column it can be as tall as the screen.
      maxHeight={inline ? 'calc(100dvh - 76px)' : POPUP_MAX_HEIGHT}
      hidden={selecting}
      inline={inline}
    />
  );
  const start = (inline: boolean) => (
    <StartBar
      show={sel.size > 0 && !selecting}
      label={startLabel}
      detail={startSub}
      onStart={(from) => onStartQuestions(areas?.length === 1 ? areas[0].label : startLabel, ids, from)}
      inline={inline}
    />
  );
  // Everything but the window fades in after a switch, while the window moves.
  const fade = switched ? 'animate-rise' : '';

  return (
    <>
    <div
      ref={rootRef}
      onPointerDown={home ? undefined : pointerDown}
      onClick={home ? undefined : click}
      // A long press on a question picks several; no menu.
      onContextMenu={home ? undefined : (e) => (e.target as Element).closest('[data-q]') && e.preventDefault()}
      className={home ? HOME_ROOT : `-mt-6 flex flex-col lg:mt-0 lg:grid lg:grid-cols-[var(--open-size)_262px_minmax(270px,640px)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:justify-center lg:gap-x-4 xl:grid-cols-[var(--open-size)_300px_minmax(340px,640px)] xl:gap-x-6 2xl:grid-cols-[var(--open-size)_338px_minmax(440px,640px)] ${wide ? '' : ids.length ? POPUP_ROOM : 'pb-32'}`}
    >
      {home ? (
        homeTitle
      ) : (
        <div key="window-head" className={`flex h-11 items-center justify-between lg:pointer-events-none lg:sticky lg:top-4 lg:z-20 lg:col-start-1 lg:row-start-1 lg:[&_button]:pointer-events-auto ${fade}`}>
          <div className="flex items-center gap-1">
            <button data-tip="window-back" onClick={back} aria-label="Back" className="press-icon -ml-2 cursor-pointer border-0 bg-transparent p-1 text-ink">
              <ChevronLeft size={26} />
            </button>
            <h1 className="text-xl font-semibold text-ink">Your window</h1>
          </div>
          <div className="-mr-2 flex items-center">
            <button
              onClick={play}
              data-tip="play"
              aria-label={replay ? 'Stop' : 'Play your history'}
              className="press-icon cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75"
            >
              {replay ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
            </button>
            <button
              onClick={toggleBest}
              disabled={bestAt === null}
              data-tip="best"
              aria-label="Your best window"
              aria-pressed={!!best}
              className={`press-icon cursor-pointer rounded-full border-0 p-2 text-ink disabled:cursor-default disabled:opacity-25 ${best ? 'bg-ink/10' : 'bg-transparent opacity-75'}`}
            >
              <Trophy size={21} />
            </button>
            <button
              onClick={() => setSharing(true)}
              data-tip="share"
              aria-label="Share your window"
              className="press-icon cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75"
            >
              <Share size={21} />
            </button>
            <button
              onClick={() => setFull(true)}
              data-tip="full-screen"
              aria-label="Show full screen"
              className="press-icon cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75"
            >
              <Maximize2 size={21} />
            </button>
          </div>
        </div>
      )}

      <div
        key="window"
        className={home ? HOME_WINDOW_BOX : 'flex justify-center pt-2 lg:sticky lg:top-[50px] lg:col-start-1 lg:row-start-2 lg:-mt-2.5 lg:pt-0 xl:top-11 xl:-mt-4'}
      >
        {/* Hidden while full screen, where its copy grows out of and back into this spot. */}
        <div ref={winRef} data-tip={home ? 'window' : 'panes'} className={`rounded-full ${introSky}`} style={landing || (full && !home) ? { visibility: 'hidden' } : undefined}>
          <RoseWindow
            progress={shown}
            size={home ? HOME_SIZE : OPEN_SIZE}
            onOpen={home ? () => switchTo(onOpenWindow) : undefined}
            selected={sel}
            rotation={rot}
            intro={intro}
          />
        </div>
      </div>

      {/* On a wide screen, under the window: Start, and while history plays the date and count, in the corner beside
          the bottom of the window. */}
      {!home && wide && (
        <div key="window-start" className={`lg:sticky lg:top-[calc(50px+var(--open-size))] lg:col-start-1 lg:row-start-3 xl:top-[calc(44px+var(--open-size))] ${fade}`}>
          {caption && <p className="absolute left-0 top-0 text-[13px] leading-[18px] text-muted xl:-top-[18px]">{caption}</p>}
          {/* Where Start goes once something is picked. */}
          {note && !ids.length && <p className="mt-3 text-center" onClick={(e) => e.stopPropagation()}>{note}</p>}
          {/* A click on the page's empty space clears what is picked; one on Start mustn't. */}
          <div className="mx-auto max-w-[420px]" onClick={(e) => e.stopPropagation()}>{start(true)}</div>
        </div>
      )}

      {!home && (
        <div
          key="window-tabs"
          role="group"
          aria-label="Under the window"
          className={`sticky top-0 z-10 -mx-6 mt-2 flex border-b border-line bg-page px-5 lg:z-20 lg:col-span-2 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:mt-0 lg:px-0 ${fade}`}
        >
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                if (t !== 'questions') clear();
                setTab(t);
              }}
              aria-pressed={tab === t}
              className={`-mb-px h-11 flex-1 cursor-pointer border-0 border-b-[2.5px] border-solid bg-transparent text-[15px] ${
                tab === t ? 'border-ink font-semibold text-ink' : 'border-transparent text-muted mouse:hover:text-ink'
              }`}
            >
              {TABS[t]}
            </button>
          ))}
        </div>
      )}

      {/* On a wide screen the picked questions have their own column, as on Categories. Its clicks stay here: a click on the page's empty space clears what is picked. */}
      {!home && wide && tab === 'questions' && (
        <div key="window-panel" onClick={(e) => e.stopPropagation()} className={`lg:sticky lg:top-[60px] lg:col-start-3 lg:row-span-2 lg:row-start-2 lg:mt-3 ${fade}`}>
          {ids.length === 0 ? (
            <QuestionPlaceholder>
              <Tap /> on the window or the list to choose a question or category; Ctrl-<Tap lower /> or Shift-<Tap lower /> to choose several.
            </QuestionPlaceholder>
          ) : (
            !full && popup(true)
          )}
        </div>
      )}

      {home ? (
        <HomeLinks
          key="home-links"
          fade={fade}
          jump={jump}
          onStart={onStart}
          onOpenCategories={onOpenCategories}
          onOpenCatechism={onOpenCatechism}
          onOpenSettings={onOpenSettings}
        />
      ) : tab !== 'questions' ? (
        <div key="window-profile" className="lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mx-auto lg:w-full lg:max-w-[540px]">
          {caption && <p className="mt-2.5 text-center text-[13px] leading-snug text-muted lg:hidden">{caption}</p>}
          {tab === 'profile' ? (
            <ProfileTab progress={progress} onJoined={() => setTab('leaderboard')} onOpenSync={onOpenSync} />
          ) : (
            <Leaderboard onOpenProfile={() => setTab('profile')} onOpenSync={onOpenSync} />
          )}
        </div>
      ) : (
        <div key="window-body" className={`lg:col-start-2 lg:row-span-2 lg:row-start-2 ${fade}`}>
          {note && <p className="mt-2.5 text-center lg:hidden">{note}</p>}
          <p className="mx-auto mb-1 mt-2.5 min-h-[36px] max-w-[300px] text-center text-[13px] leading-snug text-muted lg:hidden">
            {caption || <><Tap /> on the window to choose a question or category, or select below.</>}
          </p>
          {/* On a wide screen the medals stay at the top of the list as it scrolls. */}
          <div className="lg:sticky lg:top-11 lg:z-10 lg:bg-page lg:py-3">
          <div role="group" aria-label="Pick by medal" className="relative left-1/2 mt-2 flex w-max -translate-x-1/2 gap-0.5 rounded-full border border-line bg-card p-1 lg:mt-0">
            {MARK_ORDER.map((m) => {
              const qs = byMark(m);
              const on = !set && qs.length > 0 && qs.every((q) => sel.has(q));
              return (
                <button
                  key={m}
                  data-tip={`medal-${m}`}
                  onClick={() => pickMark(m)}
                  disabled={!qs.length}
                  aria-pressed={on}
                  aria-label={`${MARK_LABELS[m]}: ${qs.length}`}
                  title={MARK_LABELS[m]}
                  className={`flex cursor-pointer items-center gap-1 rounded-full border-0 px-2 py-1.5 lg:gap-0.5 lg:px-1 xl:gap-1 xl:px-2 text-xs tabular-nums text-ink disabled:cursor-default disabled:opacity-35 ${
                    on ? 'bg-ink/10' : 'bg-transparent'
                  }`}
                >
                  <span className={`h-4 w-4 rounded-full ${MARK_STYLE[m].fill}`} />
                  {qs.length}
                  {on && m === lastMark && <span className="lg:hidden 2xl:inline">{MARK_WORDS[m]}</span>}
                </button>
              );
            })}
          </div>
          </div>
          {DIVISIONS.map((d, i) => (
            <section key={d.id}>
              {/* A division: more space above than between categories, and a line from the end of its name to the edge of the page. */}
              <div
                className={`-mr-6 ml-0.5 flex items-center gap-2.5 lg:mr-0 text-[11px] uppercase tracking-[1.1px] text-muted ${
                  i === 0 ? 'mt-4' : 'mt-9'
                }`}
              >
                {d.label.replace('Division ', '').replace(':', ' ·')}
                <span className="h-px flex-1 bg-line" />
              </div>
              {CATEGORIES.filter((c) => c.from >= d.from && c.to <= d.to).map((c, j) => (
                <div key={c.id} className={j === 0 ? 'mt-3' : 'mt-5'}>
                  {/* Only the title picks the category; the space beside it clears, like any gap. */}
                  <div className="flex items-baseline justify-between gap-2.5 pb-1.5">
                    <button
                      data-set={c.id}
                      className={`press-tint cursor-pointer rounded-md border-0 bg-transparent p-0 text-left text-sm font-semibold text-ink ${
                        set === c.id ? 'underline underline-offset-[3px]' : ''
                      }`}
                    >
                      {c.label}
                    </button>
                    <small className="shrink-0 text-xs text-muted">{range(c.from, c.to)}</small>
                  </div>
                  <div className="flex flex-wrap gap-[3px] lg:gap-1">
                    {idsForQuestionSet(c.id).map((q) => {
                      const on = sel.has(q);
                      return (
                        <span
                          key={q}
                          data-q={q}
                          role="checkbox"
                          aria-checked={on}
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key !== ' ' && e.key !== 'Enter') return;
                            e.preventDefault();
                            keyPick(q, e.shiftKey);
                          }}
                          aria-label={`Question ${q}`}
                          style={picking && on ? { animationDelay: `${-(q % 7) * 0.05}s` } : undefined}
                          className={`relative flex h-[30px] w-[30px] lg:h-[34px] lg:w-[34px] lg:text-xs cursor-pointer touch-none select-none items-center justify-center rounded text-[11px] tabular-nums transition-transform duration-150 active:scale-90 motion-reduce:active:scale-100 [-webkit-touch-callout:none] ${picking && on ? 'motion-safe:animate-wiggle' : ''} ${
                            MARK_STYLE[questionMark(shown, q)].tile
                          } ${on ? 'outline outline-2 outline-offset-1 outline-ink' : sel.size ? 'opacity-40' : ''}`}
                        >
                          {q}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          ))}

        </div>
      )}
      {/* Inside the page, so tapping and dragging across its window picks questions the same way. */}
      {!home && full && (
        <WindowFullScreen
          progress={shown}
          selected={sel}
          rotation={rot}
          playing={!!replay}
          hist={caption}
          best={!!best}
          onBest={bestAt === null ? undefined : toggleBest}
          from={winRef}
          onPlay={play}
          onShare={() => setSharing(true)}
          onClose={closeFull}
        />
      )}
    </div>
    {!home && <ShareSheet open={sharing} progress={viewed} dark={full} onClose={closeShare} />}
    {/* Not full screen, where it would cover the window; Start still shows. */}
    {!home && !wide && ids.length > 0 && !full && popup(false)}
    {/* Outside the page: its fade-in would otherwise carry the button down with it. */}
    {!home && (!wide || full) && start(false)}
    </>
  );
}

const homeButton =
  'inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-accent text-lg font-medium text-white';

/** Under the window on Home: Jump in, Practise Category, Catechism and Settings. */
function HomeLinks({
  fade,
  jump,
  onStart,
  onOpenCategories,
  onOpenCatechism,
  onOpenSettings,
}: {
  fade: string;
  /** What Jump in will start, once worked out. */
  jump: JumpIn | null;
  onStart: (jump: JumpIn | null, from?: DOMRect) => void;
  onOpenCategories: () => void;
  onOpenCatechism: () => void;
  onOpenSettings: () => void;
}) {
  // Jump in folds into a dot while the rest of Home sinks away (lib/startFromButton.ts).
  const go = (e: React.MouseEvent<HTMLButtonElement>) =>
    void startFromButton(e.currentTarget).then((from) => from !== null && onStart(jump, from));

  return (
    <>
      <p className={`mb-6 mt-3 text-sm text-muted ${HOME_RIGHT} lg:row-start-5 lg:mb-0 lg:mt-8 lg:text-center ${fade}`}><Tap /> the window to view your progress</p>
      <div className={`flex w-full flex-col gap-3 ${HOME_RIGHT} lg:row-start-3 ${fade}`}>
        <button
          data-tip="jump-in"
          onClick={go}
          className={homeButton}
          aria-label={jump ? `Jump in: ${jump.title}. ${jump.reason}` : undefined}
        >
          {jump ? (
            // What it will start and why, so the button says what a tap does.
            <span className="flex flex-col items-center leading-tight">
              <span>Jump in · {jump.range}</span>
              <span className="text-[13px] font-normal opacity-80">{jump.reason}</span>
            </span>
          ) : (
            'Jump in'
          )}
          <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
        <button data-tip="categories" onClick={onOpenCategories} className={homeButton}>
          Practise Category <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
      </div>
      <nav className={`mt-6 flex flex-col items-center gap-[18px] ${HOME_RIGHT} lg:row-start-4 ${fade}`}>
        <button data-tip="reference" onClick={onOpenCatechism} className={link}>
          Catechism Reference
        </button>
        <button data-tip="settings" onClick={onOpenSettings} className={link}>
          Settings
        </button>
      </nav>
    </>
  );
}
