'use client';

import { useEffect, useRef } from 'react';
import { getAllQuestions, questionMark, type ProgressState } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { Medal } from './SessionSummary';

const QUESTIONS = getAllQuestions();

/**
 * The card above Start on the window's page and Categories: each picked
 * question with its medal (or "Not tried") and a link to its place on the
 * Catechism page. Several questions scroll inside the card; Clear selection
 * stays pinned to its bottom. The card's height is put in --popup-h, so the
 * page under it can leave just that much room to scroll (POPUP_ROOM).
 */
/** Bottom padding for a page under the card: enough to scroll its last row clear of it. */
export const POPUP_ROOM = 'pb-[calc(var(--popup-h,0px)+80px)]';

export function QuestionPopup({
  ids,
  progress,
  onOpen,
  onClear,
  maxHeight = '38dvh',
}: {
  ids: number[];
  progress: ProgressState;
  onOpen: (id: number) => void;
  onClear: () => void;
  /** A CSS length; the card scrolls beyond it. */
  maxHeight?: string;
}) {
  useBackLayer(true, onClear);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = boxRef.current!;
    const root = document.documentElement;
    const seen = new ResizeObserver(() => root.style.setProperty('--popup-h', `${box.offsetHeight}px`));
    seen.observe(box);
    return () => {
      seen.disconnect();
      root.style.removeProperty('--popup-h');
    };
  }, []);
  return (
    <div ref={boxRef} className="fixed inset-x-0 bottom-[104px] z-20 mx-auto max-w-[420px] px-5">
      <div
        key={ids.join()}
        style={{ maxHeight }}
        className="overflow-y-auto rounded-[18px] border border-line bg-white px-[18px] shadow-[0_8px_24px_rgba(0,0,0,.12)] animate-[rise_.25s_both]"
      >
        {ids.map((id) => {
          const mark = questionMark(progress, id);
          return (
            <div key={id} className="border-b border-line py-3 last:border-b-0">
              <p className="text-[15px] font-semibold leading-snug text-ink">
                <span className="text-accent">{id}.</span> {QUESTIONS.find((q) => q.id === id)?.question}
              </p>
              <div className="mt-1.5 flex items-center gap-3">
                {mark === 'new' ? <span className="text-[13px] text-muted">Not tried</span> : <Medal level={mark} size={20} />}
                <button
                  onClick={() => onOpen(id)}
                  className="cursor-pointer border-0 bg-transparent p-0 text-sm text-accent underline underline-offset-[3px]"
                >
                  Go to question page
                </button>
              </div>
            </div>
          );
        })}
        <div className="sticky bottom-0 -mx-[18px] border-t border-line bg-white py-2.5 text-center">
          <button onClick={onClear} className="cursor-pointer border-0 bg-transparent p-0 text-sm text-muted">
            Clear selection
          </button>
        </div>
      </div>
    </div>
  );
}
