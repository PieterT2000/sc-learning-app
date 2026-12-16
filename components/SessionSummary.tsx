'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { LEVEL_RANK, type Level } from '@/lib/scoring';
import { MARK_RANK, type CatechismQuestion, type Mark } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { WordChips } from './WordChips';
import { DockButton, GradeBar } from './HandsFreeMode';

const LEVELS: readonly Level[] = ['gold', 'silver', 'bronze', 'none'];
type Filter = Level | 'up' | null;

/** The overall mark went up this session (to a medal, not just to "no grade"). */
const isUp = (a: SessionAnswer) => a.after !== 'none' && MARK_RANK[a.after] > MARK_RANK[a.before];

const MEDAL_NAMES: Record<Mark, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: 'No grade', new: 'Not tried' };

function Medal({ level, size, up }: { level: Mark; size: number; up?: boolean }) {
  return (
    <span role="img" aria-label={MEDAL_NAMES[level] + (up ? ', improved' : '')} className="relative inline-flex flex-none">
      <span
        className={`medal-${level === 'new' ? 'none' : level} inline-block rounded-full`}
        style={{ width: size, height: size }}
      />
      {up && (
        <span className="absolute -right-1.5 -top-1 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-accent text-[11px] font-bold text-white shadow-[0_0_0_2px_#f8f7f4]">
          ↑
        </span>
      )}
    </span>
  );
}

function Detail({ a }: { a: SessionAnswer }) {
  return (
    <>
      <WordChips diffs={a.result.diffs} className="m-0 text-[15px] leading-[1.8]" />
      <div className="mt-2.5 border-l-[3px] border-line py-1 pl-3 text-sm leading-relaxed text-[#444]">
        {a.question.answer}
      </div>
    </>
  );
}

export function SessionSummary({
  title,
  questions,
  answers,
  startedAt,
  onPractiseAgain,
  onDone,
}: {
  title: string;
  questions: CatechismQuestion[];
  answers: SessionAnswer[];
  startedAt: number;
  onPractiseAgain: (ids: number[]) => void;
  onDone: () => void;
}) {
  const [small, setSmall] = useState(false);
  const [filter, setFilter] = useState<Filter>(null);
  const [openIds, setOpenIds] = useState<Set<number>>(new Set());
  const [secs] = useState(() => Math.round((Date.now() - startedAt) / 1000));
  // A second tap on Next for the last question lands here: ignore the bottom buttons briefly.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(timer);
  }, []);
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  const count = (l: Level) => answers.filter((a) => a.result.level === l).length;
  const improved = answers.filter(isUp);
  const weakestFirst = [...answers].sort((a, b) => LEVEL_RANK[a.result.level] - LEVEL_RANK[b.result.level]);
  const ungradedIds = answers.filter((a) => a.result.level === 'none').map((a) => a.question.id);
  const belowGoldIds = answers.filter((a) => a.result.level !== 'gold').map((a) => a.question.id);

  // The medals and figures glide between the big view and the row at the top:
  // note where they were, let React move them, then animate from the old place.
  const topRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const before = useRef<DOMRect[] | null>(null);
  const flipEls = () => [...(topRef.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? [])];

  const moveTo = (toSmall: boolean) => {
    if (toSmall === small) return;
    before.current = flipEls().map((e) => e.getBoundingClientRect());
    setSmall(toSmall);
  };

  useLayoutEffect(() => {
    const first = before.current;
    if (!first) return;
    before.current = null;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = flipEls();
    els.forEach((e, i) => {
      const now = e.getBoundingClientRect();
      e.style.transformOrigin = '0 0';
      e.style.transition = 'none';
      e.style.transform = `translate(${first[i].left - now.left}px, ${first[i].top - now.top}px) scale(${first[i].height / now.height})`;
    });
    void topRef.current?.offsetWidth; // apply the old place before animating from it
    els.forEach((e) => {
      e.style.transition = 'transform .6s cubic-bezier(.45,0,.2,1)';
      e.style.transform = '';
    });
  }, [small]);

  const choose = (f: Exclude<Filter, null>) => {
    // Tapping the selected one again shows every answer.
    setFilter(small && filter === f ? null : f);
    if (listRef.current) listRef.current.scrollTop = 0;
    moveTo(true);
  };

  // Back to the opening view: scroll up, or swipe down, at the top of the list.
  const back = () => {
    if (small && (listRef.current?.scrollTop ?? 0) === 0) {
      setFilter(null);
      moveTo(false);
    }
  };
  const swipe = {
    onWheel: (e: React.WheelEvent) => e.deltaY < -8 && back(),
    onPointerDown: (e: React.PointerEvent) => {
      const y0 = e.clientY;
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (ev.type === 'pointerup' && ev.clientY - y0 > 60) back();
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    },
  };

  const toggle = (id: number) =>
    setOpenIds((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // empty: greyed out (the improved figure only; medals stay in full colour at 0).
  const tile = (selected: boolean, empty = false) =>
    `cursor-pointer rounded-xl border-0 transition-[background-color,opacity] duration-200 disabled:cursor-default ${
      selected ? 'bg-accent-soft' : 'bg-transparent'
    } ${empty ? 'opacity-20' : filter && !selected ? 'opacity-40' : ''}`;

  const list = filter === 'up' ? improved : answers.filter((a) => a.result.level === filter);

  return (
    <div className="fixed inset-0 z-10 bg-page">
      <div className="relative mx-auto flex h-full max-w-[420px] flex-col">
        <div className="flex-none px-[22px] pt-4">
          <h1 className="mb-3.5 truncate text-[19px] font-semibold text-ink">{title}</h1>
          <GradeBar questions={questions} given={new Map(answers.map((a) => [a.question.id, a.result.level]))} />
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={topRef}
            {...swipe}
            className={`touch-none px-[22px] ${
              small ? 'flex-none border-b border-line pb-2 pt-1' : 'flex flex-1 flex-col justify-center'
            }`}
          >
            <div className={`grid ${small ? 'mt-3 grid-cols-4 gap-1' : 'grid-cols-2 gap-x-2.5 gap-y-[30px]'}`}>
              {LEVELS.map((l) => {
                const n = count(l);
                return (
                  <button
                    key={l}
                    onClick={() => choose(l)}
                    aria-pressed={filter === l}
                    disabled={n === 0}
                    aria-label={`${n} ${l === 'none' ? 'with no grade' : l}`}
                    className={`flex items-center justify-center text-ink ${small ? 'gap-2 py-[7px]' : 'gap-3.5'} ${tile(filter === l)}`}
                  >
                    <span data-flip className="inline-flex">
                      <Medal level={l} size={small ? 28 : 72} />
                    </span>
                    <b data-flip className={`inline-block font-semibold tabular-nums leading-none ${small ? 'text-xl' : 'text-[46px]'}`}>
                      {n}
                    </b>
                  </button>
                );
              })}
            </div>

            <div
              className={`grid grid-cols-3 ${small ? 'mt-1 pt-0.5' : 'mt-9 border-y border-line py-3.5'}`}
            >
              {[
                [String(answers.length), 'answered'],
                [time, 'time'],
              ].map(([v, k]) => (
                <div key={k} className={`flex items-center px-0 py-1 ${small ? 'flex-row items-baseline justify-center gap-[5px] py-1.5' : 'flex-col gap-[3px]'}`}>
                  <b data-flip className={`inline-block font-semibold tabular-nums leading-[1.1] text-ink ${small ? 'text-[15px]' : 'text-2xl'}`}>
                    {v}
                  </b>
                  <span data-flip className="inline-block text-xs text-muted">
                    {k}
                  </span>
                </div>
              ))}
              <button
                onClick={() => choose('up')}
                aria-pressed={filter === 'up'}
                disabled={improved.length === 0}
                className={`flex items-center ${small ? 'flex-row items-baseline justify-center gap-[5px] py-1.5' : 'flex-col gap-[3px] py-1'} ${tile(filter === 'up', improved.length === 0)}`}
              >
                <b data-flip className={`inline-block font-semibold tabular-nums leading-[1.1] text-ink ${small ? 'text-[15px]' : 'text-2xl'}`}>
                  ↑ {improved.length}
                </b>
                <span data-flip className="inline-block text-xs text-muted">
                  improved
                </span>
              </button>
            </div>

            {!small && <p className="mt-6 text-center text-[15px] text-muted">Tap a medal to see your answers</p>}
          </div>

          {small && (
            <div
              ref={listRef}
              {...swipe}
              className="min-h-0 flex-1 animate-rise overflow-y-auto motion-reduce:animate-none px-[22px] pb-5 pt-1 [scrollbar-width:none]"
            >
              {filter
                ? list.map((a) => (
                    <div key={a.question.id} className="border-b border-line pb-[18px] pt-4">
                      <div className="mb-2 flex items-center gap-2.5 text-[13px] text-muted">
                        <Medal level={a.result.level} size={22} up={isUp(a)} />
                        Question {a.question.id}
                        {filter === 'up' && (
                          <span className="ml-auto flex items-center gap-[5px]">
                            <Medal level={a.before} size={16} /> → <Medal level={a.after} size={20} />
                          </span>
                        )}
                      </div>
                      <p className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">{a.question.question}</p>
                      <Detail a={a} />
                    </div>
                  ))
                : weakestFirst.map((a) => {
                    const open = openIds.has(a.question.id);
                    return (
                      <div key={a.question.id} className="border-b border-line">
                        <button
                          onClick={() => toggle(a.question.id)}
                          aria-expanded={open}
                          className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent py-3 text-left"
                        >
                          <Medal level={a.result.level} size={22} up={isUp(a)} />
                          <span className="w-[30px] flex-none text-[13px] text-muted">Q{a.question.id}</span>
                          <span className="flex-1 text-[15px] leading-snug text-ink">{a.question.question}</span>
                          <ChevronRight
                            size={16}
                            strokeWidth={2.25}
                            aria-hidden
                            className={`flex-none text-accent transition-transform ${open ? 'rotate-90' : ''}`}
                          />
                        </button>
                        {open && (
                          <div className="pb-4 pl-[76px]">
                            <Detail a={a} />
                          </div>
                        )}
                      </div>
                    );
                  })}
            </div>
          )}
        </div>

        <div className="relative z-[5] flex flex-none items-start justify-around border-t border-line bg-card px-[18px] pb-7 pt-3">
          <DockButton label="Retry ungraded" wide disabled={!ungradedIds.length} onClick={() => ready && onPractiseAgain(ungradedIds)}>
            <Medal level="none" size={20} />
          </DockButton>
          <DockButton label="Done" primary onClick={() => ready && onDone()}>
            <Check size={30} strokeWidth={2.25} aria-hidden />
          </DockButton>
          <DockButton label="Retry silver and below" wide disabled={!belowGoldIds.length} onClick={() => ready && onPractiseAgain(belowGoldIds)}>
            <span className="flex">
              {(['silver', 'bronze', 'none'] as const).map((l, i) => (
                <span
                  key={l}
                  className={`medal-${l} inline-block h-[15px] w-[15px] rounded-full ${i ? '-ml-[5px]' : ''}`}
                />
              ))}
            </span>
          </DockButton>
        </div>
      </div>
    </div>
  );
}
