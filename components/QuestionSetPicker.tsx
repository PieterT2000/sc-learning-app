'use client';

import { useState } from 'react';
import { ALL_SET_ID, childSets, questionSetById, questionSetSize, type QuestionSet } from '@/lib/questionSets';

const LABEL_SIZE = ['text-base', 'text-sm', 'text-sm', 'text-[13px]'] as const;

/** One set as a box: a tappable header, then its child sets as boxes inside it. */
function SetBox({
  set,
  selected,
  onChoose,
}: {
  set: QuestionSet;
  selected: string;
  onChoose: (id: string) => void;
}) {
  const active = set.id === selected;
  const children = childSets(set);
  const range = set.from === set.to ? `Q${set.from}` : `Q${set.from}–${set.to}`;

  return (
    // Hover highlights only the innermost box under the pointer, not its parents.
    <div
      className={`set-box rounded-xl border-2 [&:hover:not(:has(.set-box:hover))]:border-accent [&:hover:not(:has(.set-box:hover))]:bg-accent-soft ${
        active ? 'border-accent bg-accent-soft' : 'border-line bg-white'
      }`}
    >
      <button
        onClick={() => onChoose(set.id)}
        aria-pressed={active}
        className="flex w-full cursor-pointer items-baseline justify-between gap-2.5 border-0 bg-transparent px-3 py-2.5 text-left"
      >
        <span className={`${LABEL_SIZE[set.level]} font-semibold leading-[1.35] text-ink`}>
          {active ? '✓ ' : ''}
          {set.label}
        </span>
        <span className="shrink-0 text-xs text-muted">{range}</span>
      </button>
      {children.length > 0 && (
        <div className="flex flex-col gap-1.5 px-2 pb-2">
          {children.map((c) => (
            <SetBox key={c.id} set={c} selected={selected} onChoose={onChoose} />
          ))}
        </div>
      )}
    </div>
  );
}

export function QuestionSetPicker({
  onBack,
  onStart,
}: {
  onBack: () => void;
  onStart: (setId: string) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const chosen = selected ? questionSetById(selected) : null;

  return (
    <div className="flex flex-col pb-24">
      <div className="flex items-center justify-between pb-4 pt-3 text-xs text-muted">
        <button
          onClick={onBack}
          className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent"
        >
          &larr; Home
        </button>
        <span>Choose questions</span>
      </div>

      <SetBox
        set={questionSetById(ALL_SET_ID)}
        selected={selected ?? ''}
        onChoose={(id) => setSelected(id === selected ? null : id)}
      />

      {chosen && (
        <div className="fixed inset-x-0 bottom-0 mx-auto max-w-[420px] bg-page px-6 pb-6 pt-3">
          <button
            onClick={() => onStart(chosen.id)}
            className="min-h-14 w-full cursor-pointer rounded-full border-0 bg-accent px-4 py-3 text-base font-medium text-white"
          >
            Start · {chosen.label} · {questionSetSize(chosen.id)} questions
          </button>
        </div>
      )}
    </div>
  );
}
