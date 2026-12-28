'use client';

import { ChevronDown, X } from 'lucide-react';
import { numbersIn, phrasesOf, splitAnswer, type FisherQuestion } from '@/lib/fisher';

/** The catechism's answer. The phrases Fisher explains have a dotted underline; tapping one picks it. */
export function PhrasedAnswer({ id, answer, picked, hidden, onPick }: {
  id: number;
  answer: string;
  picked: string | null;
  /** Behind the Hide answer shutter: out of the keyboard's reach. */
  hidden: boolean;
  onPick: (phrase: string) => void;
}) {
  return (
    <>
      {splitAnswer(answer, Object.keys(phrasesOf(id))).map(({ text, phrase }, i) =>
        phrase ? (
          // Not a <button>: one can't wrap across lines as words do.
          <span
            key={i}
            role="button"
            tabIndex={hidden ? -1 : 0}
            aria-expanded={picked === text}
            onClick={() => onPick(text)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onPick(text);
            }}
            className={`cursor-pointer rounded-[3px] underline decoration-dotted decoration-1 underline-offset-[5px] transition-colors ${
              picked === text ? 'bg-accent/20 decoration-accent' : 'decoration-accent/50 mouse:hover:bg-accent/10'
            }`}
          >
            {text}
          </span>
        ) : (
          text
        )
      )}
    </>
  );
}

/** Fisher's questions on a phrase of the answer, or all of them, in place of the scripture references. Tap one for its answer. */
export function FisherPanel({ id, phrase, questions, failed, hidden, onAll, onClose }: {
  id: number;
  /** null: every question. */
  phrase: string | null;
  /** undefined while loading. */
  questions: FisherQuestion[] | undefined;
  failed: boolean;
  hidden: boolean;
  onAll: () => void;
  onClose: () => void;
}) {
  const tab = hidden ? -1 : undefined;
  const wanted = phrase === null ? null : new Set(numbersIn(phrasesOf(id)[phrase] ?? ''));
  const shown = questions?.filter(([n]) => !wanted || wanted.has(n));
  return (
    <section
      data-fisher
      aria-label="Fisher's Catechism"
      className="mt-[1.5em] cursor-auto border-t border-black/10 pt-[0.8em] text-[0.82em] lg:mt-[1.6em] lg:max-w-[900px] lg:pt-6 lg:text-[17px]"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="pt-1 leading-[1.4] text-[#6b6860]">
          Fisher&rsquo;s Catechism{phrase !== null && <> on <span className="italic text-accent">{phrase}</span></>}
        </h2>
        <button onClick={onClose} tabIndex={tab} aria-label="Back to the scripture references" className="press-icon -mr-2 -mt-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent text-accent">
          <X size={18} aria-hidden />
        </button>
      </div>
      {!shown && <p className="py-3 text-[#6b6860]" role="status">{failed ? 'This could not be loaded. Check your connection and try again.' : 'Loading…'}</p>}
      {shown?.map(([n, question, answer]) => (
        <details key={`${phrase}-${n}`} className="group border-b border-black/10">
          <summary tabIndex={tab} className="flex cursor-pointer list-none items-start justify-between gap-3 py-[0.7em] leading-[1.45] [&::-webkit-details-marker]:hidden">
            <span className="group-open:font-semibold">{question}</span>
            <ChevronDown size={16} aria-hidden className="mt-[0.25em] shrink-0 text-[#6b6860] transition-transform group-open:rotate-180" />
          </summary>
          <p className="pb-[1em] pr-6 leading-[1.6] text-[#444]">{answer}</p>
        </details>
      ))}
      {phrase !== null && questions && (
        <button onClick={onAll} tabIndex={tab} className="mt-[1.1em] cursor-pointer border-0 bg-transparent p-0 text-left text-accent underline underline-offset-[3px]">
          All {questions.length} of Fisher&rsquo;s questions on this answer
        </button>
      )}
    </section>
  );
}
