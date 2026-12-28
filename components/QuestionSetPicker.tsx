'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { ALL_SET_ID, areasTitle, childSets, questionSetById, type QuestionSet } from '@/lib/questionSets';
import { loadProgress, questionMark, type ProgressState } from '@/lib/progressStore';
import { keepAbovePopup, POPUP_ROOM, QuestionPopup } from './QuestionPopup';
import { Tap } from './Tap';
import { StartBar } from './StartBar';
import { useWide } from '@/lib/useWide';
import { HOLD_MS } from './WindowScreens';

const range = (s: QuestionSet) => (s.from === s.to ? `Q${s.from}` : `Q${s.from}–${s.to}`);
const tree = (s: QuestionSet): QuestionSet[] => [s, ...childSets(s).flatMap(tree)];
/** True when a sits inside b (a smaller area within a larger one). */
const inside = (a: QuestionSet, b: QuestionSet) =>
  a.id !== b.id && a.level > b.level && a.from >= b.from && a.to <= b.to;

const LINE = [
  'text-[17px] italic mb-1.5',
  'mt-4 text-xs uppercase tracking-[1.6px]',
  'mt-2 text-base font-semibold',
  'pl-[22px] text-sm lg:text-[15px]',
] as const;

/**
 * Categories: the booklet's contents page (design/categories/categories-final.html).
 * Tap a line to choose that area. Hold one to start choosing several: then each tap adds or
 * removes an area, until none is chosen. Ctrl-click adds or removes one too.
 * Shift-click adds every line from the last one clicked. Start rises
 * while anything is chosen, with the chosen questions in a card above it.
 */
export function QuestionSetPicker({
  onBack,
  onStart,
  onOpenQuestion,
  chooseFirst = [],
}: {
  onBack: () => void;
  onStart: (ids: number[], title: string, from?: DOMRect) => void;
  /** The Catechism page, opened at this question. */
  onOpenQuestion: (id: number) => void;
  /** Areas chosen as the page opens (from session history). */
  chooseFirst?: string[];
}) {
  const wide = useWide();
  const [lines] = useState(() => tree(questionSetById(ALL_SET_ID)));
  const [chosenIds, setChosenIds] = useState<string[]>(chooseFirst);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  useEffect(() => setProgress(loadProgress()), []);
  // After a hold, taps add or remove areas instead of choosing just one, until nothing is chosen.
  const [picking, setPicking] = useState(chooseFirst.length > 1);
  useEffect(() => {
    if (!chosenIds.length) setPicking(false);
  }, [chosenIds]);
  const hold = useRef<{ timer?: ReturnType<typeof setTimeout>; held: boolean }>({ held: false });
  const chosen = chosenIds.map(questionSetById).sort((a, b) => a.from - b.from);

  // A tap chooses just this area, or unchooses it if it was the only one.
  const tap = (s: QuestionSet) => setChosenIds((ids) => (ids.length === 1 && ids[0] === s.id ? [] : [s.id]));
  // The last line clicked without Shift: Shift-click adds every line from it to the one clicked.
  const anchor = useRef<number | null>(null);
  // Of the lines in between, the smallest areas: a larger one would take in more than was between them.
  const shiftPick = (i: number) => {
    const a = anchor.current ?? i;
    const span = lines.slice(Math.min(a, i), Math.max(a, i) + 1);
    const add = span.filter((s) => !span.some((o) => inside(o, s)));
    setChosenIds((ids) => [
      ...ids.filter((id) => { const o = questionSetById(id); return !add.some((s) => s.id === id || inside(o, s) || inside(s, o)); }),
      ...add.map((s) => s.id),
    ]);
  };
  // A hold adds the area, dropping any chosen area it contains or sits inside, or removes it.
  const pick = (s: QuestionSet) =>
    setChosenIds((ids) =>
      ids.includes(s.id)
        ? ids.filter((id) => id !== s.id)
        : [...ids.filter((id) => { const o = questionSetById(id); return !inside(o, s) && !inside(s, o); }), s.id],
    );

  // Chosen areas never overlap, so their ranges can simply be joined.
  const ids = chosen.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i));
  const title = areasTitle(chosen) ?? chosen.map((s) => s.label).join(', ');

  const start = (inline: boolean) => (
    <StartBar
      show={chosen.length > 0}
      label={areasTitle(chosen) ?? `${chosen.length} areas`}
      detail={`${ids.length} question${ids.length === 1 ? '' : 's'} · ${chosen.map(range).join(', ')}`}
      onStart={(from) => onStart(ids, title, from)}
      inline={inline}
    />
  );

  return (
    // On a wide screen the contents are on the left; the hint, then the chosen questions and Start, on the right.
    <div className={`flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-16 ${chosen.length && !wide ? POPUP_ROOM : 'pb-32'}`}>
      <div className="-ml-2 flex h-11 items-center gap-1 lg:col-start-1 lg:row-start-1">
        <button
          onClick={onBack}
          aria-label="Back"
          className="press-icon flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-accent"
        >
          <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
        </button>
        <h1 className="text-xl font-semibold text-ink">Categories</h1>
      </div>

      <p className="mb-[18px] mt-1.5 text-center text-[15px] text-muted lg:hidden">Choose a category to practise, then <Tap lower /> start</p>

      {/* On a wide screen: the chosen questions and Start beside the contents, or a place waiting for them. */}
      {wide && (
        <div className="sticky top-10 col-start-2 row-start-1 row-end-3">
          {progress && chosen.length > 0 ? (
            <QuestionPopup ids={ids} progress={progress} onOpen={onOpenQuestion} onClear={() => setChosenIds([])} maxHeight="calc(100dvh - 200px)" inline />
          ) : (
            <div className="flex h-[240px] items-center justify-center rounded-[18px] border-[1.5px] border-dashed border-line px-10 text-center text-[15px] leading-relaxed text-muted">
              <p>
                Choose a category to practise, then <Tap lower /> start. <Tap /> one to choose it; Ctrl-<Tap lower /> or Shift-<Tap lower /> to choose several.
              </p>
            </div>
          )}
          {start(true)}
        </div>
      )}

      {/* On a wide screen in two columns, so most of the contents fit on the screen. */}
      <div className="lg:col-start-1 lg:row-start-2 lg:columns-2 lg:gap-10 lg:pl-3 lg:[&>button]:break-inside-avoid">
      {lines.map((s, i) => {
        const sel = chosenIds.includes(s.id);
        const within = chosen.some((c) => inside(s, c));
        return (
          <button
            key={s.id}
            onPointerDown={(e) => {
              const line = e.currentTarget;
              clearTimeout(hold.current.timer);
              hold.current = {
                held: false,
                timer: setTimeout(() => {
                  hold.current.held = true;
                  anchor.current = i;
                  setPicking(true);
                  navigator.vibrate?.(10);
                  pick(s);
                  keepAbovePopup(line);
                }, HOLD_MS),
              };
            }}
            // Scrolling the page cancels the press.
            onPointerCancel={() => clearTimeout(hold.current.timer)}
            onPointerLeave={() => clearTimeout(hold.current.timer)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              clearTimeout(hold.current.timer);
              keepAbovePopup(e.currentTarget);
              if (hold.current.held) hold.current.held = false;
              else if (e.shiftKey) return shiftPick(i);
              else if (e.ctrlKey || e.metaKey || picking) pick(s);
              else tap(s);
              anchor.current = i;
            }}
            aria-pressed={sel}
            style={picking && sel ? { animationDelay: `${-(i % 7) * 0.05}s` } : undefined}
            className={`press-tint relative flex w-full cursor-pointer select-none items-baseline gap-1.5 rounded-lg [-webkit-touch-callout:none] ${picking && sel ? 'motion-safe:animate-wiggle-x' : ''} border-0 px-1.5 py-[5px] text-left text-ink ${LINE[s.level]} ${s.level === 1 && s.from > 1 ? 'lg:break-before-column lg:mt-0' : ''} ${
              sel ? 'bg-accent/15' : within ? 'bg-accent-soft' : 'bg-transparent'
            }`}
          >
            {sel && <span className="absolute -left-3 text-[13px] not-italic text-accent">✓</span>}
            <span className={`max-w-[76%] flex-none ${s.level === 0 ? 'text-center' : ''}`}>
              {s.label}
              {/* The smallest categories show a tiny medal for each question after the name's last word, a hollow grey circle for one
                  not answered or not graded, cut off where the line runs out. */}
              {progress && !childSets(s).length && (
                <span aria-hidden className="ml-1.5 inline-flex max-w-full gap-px overflow-hidden align-middle">
                  {Array.from({ length: s.to - s.from + 1 }, (_, k) => questionMark(progress, s.from + k)).map((m, k) => (
                    // The medals' inset rings would cover a disc this small, so the hollow circle gets a thinner one.
                    <span
                      key={k}
                      className={`medal-${m === 'new' ? 'none' : m} h-[7px] w-[7px] flex-none rounded-full`}
                      style={{ boxShadow: m === 'new' || m === 'none' ? 'inset 0 0 0 1px #a3a3a3' : 'none' }}
                    />
                  ))}
                </span>
              )}
            </span>
            <span className="min-w-3 flex-1 -translate-y-1 border-b-[1.5px] border-dotted border-line" />
            <span className="flex-none text-xs normal-case tracking-normal text-muted tabular-nums">{range(s)}</span>
          </button>
        );
      })}
      </div>

      {!wide && progress && chosen.length > 0 && <QuestionPopup ids={ids} progress={progress} onOpen={onOpenQuestion} onClear={() => setChosenIds([])} />}
      {!wide && start(false)}
    </div>
  );
}
