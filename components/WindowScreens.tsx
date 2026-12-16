'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, Pause, Play, Share } from 'lucide-react';
import { getAllQuestions, loadProgress, questionMark, type ProgressState } from '@/lib/progressStore';
import { idsForQuestionSet, QUESTION_SETS, questionSetById } from '@/lib/questionSets';
import { primeVoices } from '@/lib/tts';
import { MARK_STYLE } from './markStyles';
import { RoseWindow } from './RoseWindow';
import { ShareSheet } from './ShareSheet';
import { StartBar } from './StartBar';

/**
 * Home (design/home/home-v2.html) and the window's page
 * (design/window/page-final.html) share one window: tapping it on Home shrinks
 * it into place at the top of its page, and ‹ grows it back. On Home the
 * window only opens the page. On its page, tap or drag across questions, tap
 * a petal or category title for a category, the centre for the whole
 * catechism, a gap to clear; Start rises while anything is picked. ▶ replays
 * the order the questions were first answered.
 */

const TOTAL = 107;
const DIVISIONS = QUESTION_SETS.filter((s) => s.level === 1);
const CATEGORIES = QUESTION_SETS.filter((s) => s.level === 2);
const QUESTIONS = getAllQuestions();
const link = 'cursor-pointer border-0 bg-transparent p-0 text-lg text-muted';
const range = (from: number, to: number) => `Q${from}–${to}`;

interface Drag {
  from: number;
  on: boolean;
  base: Set<number>;
  x: number;
  y: number;
  speed: number;
  timer?: ReturnType<typeof setInterval>;
}

export function WindowScreens({
  mode,
  onOpenWindow,
  onBack,
  onStart,
  onStartQuestions,
  onOpenCategories,
  onOpenCatechism,
  onOpenSettings,
}: {
  mode: 'home' | 'window';
  onOpenWindow: () => void;
  onBack: () => void;
  /** Home's Jump in, given where its button shrank to (not given with reduced motion). */
  onStart: (from?: DOMRect) => void;
  /** The window page's Start, titled as the button names the questions. */
  onStartQuestions: (title: string, ids: number[]) => void;
  onOpenCategories: () => void;
  onOpenCatechism: () => void;
  onOpenSettings: () => void;
}) {
  const home = mode === 'home';
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [set, setSet] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [replay, setReplay] = useState<ProgressState | null>(null);
  const [hist, setHist] = useState('');
  const playTimer = useRef<ReturnType<typeof setInterval>>();
  const drag = useRef<Drag | null>(null);
  // A press on a question already picked it; the click that follows must not clear it.
  const pressed = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const winRef = useRef<HTMLDivElement>(null);
  // Where the window was just before switching screens; the fade only plays after a switch.
  const fromRect = useRef<DOMRect | null>(null);
  const [switched, setSwitched] = useState(false);
  const [sharing, setSharing] = useState(false);
  const closeShare = useCallback(() => setSharing(false), []);

  // localStorage is client-only; read after mount.
  useEffect(() => {
    setProgress(loadProgress());
    return () => clearInterval(playTimer.current);
  }, []);

  // The window glides and shrinks (or grows) from where it was to where it now sits.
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

  // Dragging: everything between where it started and the finger, in question
  // order. Holding near the top or bottom edge scrolls.
  useEffect(() => {
    const dragTo = (q: number) => {
      const d = drag.current!;
      const next = new Set(d.base);
      for (let i = Math.min(d.from, q); i <= Math.max(d.from, q); i++) d.on ? next.add(i) : next.delete(i);
      setSel(next);
    };
    const at = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-q]');
      if (el && rootRef.current?.contains(el)) dragTo(Number(el.dataset.q));
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      d.x = e.clientX;
      d.y = e.clientY;
      at(d.x, d.y);
      d.speed = d.y > window.innerHeight - 120 ? 12 : d.y < 60 ? -12 : 0;
      if (d.speed && !d.timer)
        d.timer = setInterval(() => {
          if (!drag.current?.speed) return;
          window.scrollBy(0, drag.current.speed);
          at(drag.current.x, drag.current.y);
        }, 16);
    };
    const up = () => {
      clearInterval(drag.current?.timer);
      drag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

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
      clear();
      setRot(0);
      onBack();
    });

  if (!progress) return null;
  const shown = replay ?? progress;

  const pointerDown = (e: React.PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-q]');
    pressed.current = !!el;
    if (!el) return;
    e.preventDefault();
    const q = Number(el.dataset.q);
    // A drag that starts on a picked question unpicks; picking a question drops a picked category.
    const base = set ? new Set<number>() : new Set(sel);
    setSet(null);
    drag.current = { from: q, on: !base.has(q), base, x: e.clientX, y: e.clientY, speed: 0 };
    const next = new Set(base);
    drag.current.on ? next.add(q) : next.delete(q);
    setSel(next);
  };

  // Spins the window, the shortest way round, to put the set at the top.
  const pickSet = (id: string) => {
    if (set === id) return clear();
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
    const s = t.closest<HTMLElement | SVGElement>('[data-set]');
    if (s) return pickSet(s.dataset.set!);
    if (t.closest('button')) return;
    clear();
  };

  const play = () => {
    if (playTimer.current) return stopReplay();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const entries = Object.entries(progress.questions).map(([id, q]) => {
      const at = q.firstAt ?? q.lastAt;
      return [id, q, at ? Date.parse(at) : 0] as const;
    });
    const end = Date.now();
    const start = Math.min(end, ...entries.map((x) => x[2]).filter(Boolean));
    let cut = 0;
    playTimer.current = setInterval(() => {
      cut = Math.min(100, cut + 1.2);
      const cutT = start + (cut / 100) * (end - start);
      const filled = entries.filter((x) => x[2] <= cutT);
      setReplay({ ...progress, questions: Object.fromEntries(filled.map(([id, q]) => [id, q])) });
      setHist(
        `${new Date(cutT).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · ${
          filled.length
        } of ${TOTAL}`
      );
      if (cut >= 100) {
        clearInterval(playTimer.current);
        playTimer.current = undefined;
        setReplay(null);
        setHist('Today');
        setTimeout(() => setHist((h) => (h === 'Today' ? '' : h)), 1500);
      }
    }, 45);
  };

  const ids = [...sel].sort((a, b) => a - b);
  const picked = set ? questionSetById(set) : null;
  const startLabel = picked
    ? picked.id === 'all'
      ? 'The whole catechism'
      : picked.label
    : ids.length === 1
      ? `Question ${ids[0]}`
      : `${ids.length} questions`;
  const startSub = picked
    ? `${ids.length} questions · ${range(picked.from, picked.to)}`
    : ids.length === 1
      ? QUESTIONS.find((q) => q.id === ids[0])?.question
      : ids.map((q) => `Q${q}`).join(', ');
  // Everything but the window fades in after a switch, while the window moves.
  const fade = switched ? 'animate-rise' : '';

  return (
    <>
    <div
      ref={rootRef}
      onPointerDown={home ? undefined : pointerDown}
      onClick={home ? undefined : click}
      // Home is never taller than the visible screen (less the page's padding), so its buttons never need a scroll.
      className={home ? 'flex max-h-[calc(100dvh-5rem)] flex-col items-center' : '-mt-6 flex flex-col pb-32'}
    >
      {home ? (
        <div key="home-title" className={`mb-[18px] text-center ${fade}`}>
          <h1 className="mb-1 text-[38px] font-medium tracking-[0.5px] text-ink">Catechesis</h1>
          <p className="text-sm text-muted">Learn the Westminster Shorter Catechism</p>
        </div>
      ) : (
        <div key="window-head" className={`flex h-11 items-center justify-between ${fade}`}>
          <div className="flex items-center gap-1">
            <button onClick={back} aria-label="Back" className="-ml-2 cursor-pointer border-0 bg-transparent p-1 text-ink">
              <ChevronLeft size={26} />
            </button>
            <h1 className="text-xl font-semibold text-ink">Your window</h1>
          </div>
          <div className="-mr-2 flex items-center">
            <button
              onClick={play}
              aria-label={replay ? 'Stop' : 'Play your history'}
              className="cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75"
            >
              {replay ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
            </button>
            <button
              onClick={() => setSharing(true)}
              aria-label="Share your window"
              className="cursor-pointer border-0 bg-transparent p-2 text-ink opacity-75"
            >
              <Share size={21} />
            </button>
          </div>
        </div>
      )}

      <div
        key="window"
        // On Home this box is 300px tall but is the one thing that gives way on a short
        // screen; the window is the largest square that fits in it.
        className={home ? 'flex h-[300px] min-h-0 w-full justify-center [container-type:size]' : 'flex justify-center pt-2'}
      >
        <div ref={winRef}>
          <RoseWindow
            progress={shown}
            size={home ? 'min(100cqw, 100cqh)' : 230}
            onOpen={home ? () => switchTo(onOpenWindow) : undefined}
            selected={sel}
            selectedSet={set}
            rotation={rot}
          />
        </div>
      </div>

      {home ? (
        <HomeLinks
          key="home-links"
          fade={fade}
          onStart={onStart}
          onOpenCategories={onOpenCategories}
          onOpenCatechism={onOpenCatechism}
          onOpenSettings={onOpenSettings}
        />
      ) : (
        <div key="window-body" className={fade}>
          <p className="mx-auto mb-1 mt-2.5 min-h-[36px] max-w-[300px] text-center text-[13px] leading-snug text-muted">
            {hist || 'Tap on the window to choose a question or category, or select below.'}
          </p>
          {DIVISIONS.map((d, i) => (
            <section key={d.id}>
              {/* A division: more space above than between categories, and a line from the end of its name to the edge of the page. */}
              <div
                className={`-mr-6 ml-0.5 flex items-center gap-2.5 text-[11px] uppercase tracking-[1.1px] text-muted ${
                  i === 0 ? 'mt-4' : 'mt-9'
                }`}
              >
                {d.label.replace('Division ', '').replace(':', ' ·')}
                <span className="h-px flex-1 bg-line" />
              </div>
              {CATEGORIES.filter((c) => c.from >= d.from && c.to <= d.to).map((c, j) => (
                <div key={c.id} className={j === 0 ? 'mt-3' : 'mt-5'}>
                  <button
                    data-set={c.id}
                    className="flex w-full cursor-pointer items-baseline justify-between gap-2.5 border-0 bg-transparent pb-1.5 pt-0 text-left text-ink"
                  >
                    <span className={`text-sm font-semibold ${set === c.id ? 'underline underline-offset-[3px]' : ''}`}>
                      {c.label}
                    </span>
                    <small className="shrink-0 text-xs text-muted">{range(c.from, c.to)}</small>
                  </button>
                  <div className="flex flex-wrap gap-[3px]">
                    {idsForQuestionSet(c.id).map((q) => {
                      const on = sel.has(q);
                      return (
                        <span
                          key={q}
                          data-q={q}
                          role="checkbox"
                          aria-checked={on}
                          aria-label={`Question ${q}`}
                          className={`relative flex h-[30px] w-[30px] cursor-pointer touch-none select-none items-center justify-center rounded text-[11px] tabular-nums ${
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
    </div>
    {!home && <ShareSheet open={sharing} progress={progress} onClose={closeShare} />}
    {/* Outside the page: its fade-in would otherwise carry the button down with it. */}
    {!home && (
      <StartBar
        show={sel.size > 0}
        label={startLabel}
        detail={startSub}
        onStart={() => onStartQuestions(picked ? picked.label : startLabel, ids)}
      />
    )}
    </>
  );
}

const homeButton =
  'inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-accent text-lg font-medium text-white';

/** Under the window on Home: Jump in, Practise Category, Catechism and Settings. */
function HomeLinks({
  fade,
  onStart,
  onOpenCategories,
  onOpenCatechism,
  onOpenSettings,
}: {
  fade: string;
  onStart: (from?: DOMRect) => void;
  onOpenCategories: () => void;
  onOpenCatechism: () => void;
  onOpenSettings: () => void;
}) {
  const going = useRef(false);

  // Jump in folds into a dot while the rest of Home sinks away; the session
  // then carries the dot on into its loader ring (components/HandsFreeMode.tsx).
  const jump = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (going.current) return;
    going.current = true;
    primeVoices(); // in the tap, for iOS; the session starts after the animation
    const btn = e.currentTarget;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onStart();
    const r = btn.getBoundingClientRect();
    const side = (r.width - r.height) / 2;
    const ease = 'cubic-bezier(.45,0,.2,1)';
    const opts = (duration: number, delay = 0): KeyframeAnimationOptions => ({ duration, delay, easing: ease, fill: 'both' });
    const row = btn.parentElement!;
    const sink = [...row.parentElement!.children, ...row.children].filter((el) => el !== row && el !== btn);
    btn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }], opts(140));
    btn.animate([{ color: '#fff' }, { color: 'rgba(255,255,255,0)' }], opts(150, 120));
    sink.forEach((el, i) =>
      el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(18px)' }], opts(320, 120 + i * 25))
    );
    btn
      .animate(
        [{ clipPath: `inset(0 0 round ${r.height / 2}px)` }, { clipPath: `inset(0 ${side}px round ${r.height / 2}px)` }],
        opts(300, 140)
      )
      .finished.then(() => onStart(new DOMRect(r.left + side, r.top, r.height, r.height)));
  };

  return (
    <>
      <p className={`mb-6 mt-3 text-sm text-muted ${fade}`}>Tap the window to view your progress</p>
      <div className={`flex w-full flex-col gap-3 ${fade}`}>
        <button onClick={jump} className={homeButton}>
          Jump in <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
        <button onClick={onOpenCategories} className={homeButton}>
          Practise Category <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
        </button>
      </div>
      <nav className={`mt-6 flex flex-col items-center gap-[18px] ${fade}`}>
        <button onClick={onOpenCatechism} className={link}>
          Catechism Reference
        </button>
        <button onClick={onOpenSettings} className={link}>
          Settings
        </button>
      </nav>
    </>
  );
}
