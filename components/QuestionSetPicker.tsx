'use client';

import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { ALL_SET_ID, childSets, questionSetById, type QuestionSet } from '@/lib/questionSets';

const range = (s: QuestionSet) => (s.from === s.to ? `Q${s.from}` : `Q${s.from}–${s.to}`);
const tree = (s: QuestionSet): QuestionSet[] => [s, ...childSets(s).flatMap(tree)];
/** True when a sits inside b (a smaller area within a larger one). */
const inside = (a: QuestionSet, b: QuestionSet) =>
  a.id !== b.id && a.level > b.level && a.from >= b.from && a.to <= b.to;

const LINE = [
  'text-[17px] italic mb-1.5',
  'mt-4 text-xs uppercase tracking-[1.6px]',
  'mt-2 text-base font-semibold',
  'pl-[22px] text-sm',
] as const;

/**
 * Categories: the booklet's contents page (design/categories/categories-final.html).
 * Tap lines to choose areas, several at once; Start rises while anything is chosen.
 */
export function QuestionSetPicker({
  onBack,
  onStart,
}: {
  onBack: () => void;
  onStart: (ids: number[], title: string) => void;
}) {
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const chosen = chosenIds.map(questionSetById).sort((a, b) => a.from - b.from);

  // Choosing an area drops any chosen area it contains or sits inside.
  const pick = (s: QuestionSet) =>
    setChosenIds((ids) =>
      ids.includes(s.id)
        ? ids.filter((id) => id !== s.id)
        : [...ids.filter((id) => { const o = questionSetById(id); return !inside(o, s) && !inside(s, o); }), s.id],
    );

  // Chosen areas never overlap, so their ranges can simply be joined.
  const ids = chosen.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i));
  const title = chosen.map((s) => s.label).join(', ');

  return (
    <div className="flex flex-col pb-32">
      <div className="-ml-2 flex h-11 items-center gap-1">
        <button
          onClick={onBack}
          aria-label="Back"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-accent"
        >
          <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
        </button>
        <h1 className="text-xl font-semibold text-ink">Categories</h1>
      </div>

      <p className="mb-[18px] mt-1.5 text-center text-[15px] text-muted">Choose a category to practise, then tap start</p>

      {tree(questionSetById(ALL_SET_ID)).map((s) => {
        const sel = chosenIds.includes(s.id);
        const within = chosen.some((c) => inside(s, c));
        return (
          <button
            key={s.id}
            onClick={() => pick(s)}
            aria-pressed={sel}
            className={`relative flex w-full cursor-pointer items-baseline gap-1.5 rounded-lg border-0 px-1.5 py-[5px] text-left text-ink ${LINE[s.level]} ${
              sel ? 'bg-accent/15' : within ? 'bg-accent-soft' : 'bg-transparent'
            }`}
          >
            {sel && <span className="absolute -left-3 text-[13px] not-italic text-accent">✓</span>}
            <span className={`max-w-[76%] flex-none ${s.level === 0 ? 'text-center' : ''}`}>{s.label}</span>
            <span className="min-w-3 flex-1 -translate-y-1 border-b-[1.5px] border-dotted border-line" />
            <span className="flex-none text-xs normal-case tracking-normal text-muted tabular-nums">{range(s)}</span>
          </button>
        );
      })}

      <div
        className={`fixed inset-x-0 bottom-0 mx-auto max-w-[420px] px-5 pb-7 transition-transform duration-[260ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
          chosen.length ? '' : 'translate-y-full'
        }`}
      >
        <button
          onClick={() => onStart(ids, title)}
          tabIndex={chosen.length ? 0 : -1}
          className="flex h-14 w-full cursor-pointer flex-col items-center justify-center rounded-full border-0 bg-accent leading-tight text-white shadow-[0_8px_24px_rgba(0,0,0,.18)]"
        >
          <span className="text-[17px] font-semibold">
            Start · {chosen.length === 1 ? chosen[0].label : `${chosen.length} areas`}
          </span>
          <small className="max-w-[290px] truncate text-xs opacity-75">
            {ids.length} question{ids.length === 1 ? '' : 's'} · {chosen.length === 1 ? range(chosen[0]) : title}
          </small>
        </button>
      </div>
    </div>
  );
}
