'use client';

import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { getAllQuestions, questionMark, type ProgressState } from '@/lib/progressStore';
import { useBackLayer } from '@/lib/useBackLayer';
import { useTapGuard } from '@/lib/useTapGuard';
import { Medal } from './Medal';

const QUESTIONS = getAllQuestions();

/** Bottom padding for a page under the card: enough to scroll its last row clear of it. */
export const POPUP_ROOM = 'pb-[calc(var(--popup-h,0px)+80px)]';

/** Scrolls the page so the line or tile just picked isn't hidden behind the card. */
export function keepAbovePopup(el: Element | null | undefined) {
  // Two frames: the card is drawn and measured, and the page given its room, first.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.querySelector('[data-popup]');
      if (!el || !card) return;
      const line = el.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      // On a wide screen the card sits beside the list, not over it.
      if (box.left >= line.right || box.right <= line.left) return;
      const over = line.bottom + 12 - box.top;
      if (over > 0) window.scrollBy({ top: over, behavior: 'smooth' });
    }),
  );
}

/** On a wide screen, holds the card's place until something is picked, and says how to pick. */
export function QuestionPlaceholder({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[240px] items-center justify-center rounded-[18px] border-[1.5px] border-dashed border-line px-6 text-center text-[15px] leading-relaxed text-muted xl:px-10">
      <p>{children}</p>
    </div>
  );
}

/**
 * The card above Start on the window's page and Categories: each picked
 * question with its medal (or "Not tried"). Tapping one goes to its place on the
 * Catechism page. Several questions scroll inside the card; Clear selection
 * stays pinned to its bottom. The card's height is put in --popup-h, so the
 * page under it can leave just that much room to scroll (POPUP_ROOM).
 */

export function QuestionPopup({
  ids,
  progress,
  onOpen,
  onClear,
  maxHeight = '38dvh',
  hidden = false,
  inline = false,
}: {
  ids: number[];
  progress: ProgressState;
  onOpen: (id: number) => void;
  onClear: () => void;
  /** A CSS length; the card scrolls beyond it. */
  maxHeight?: string;
  /** Out of sight and out of the way of a finger, but keeping its room on the page. */
  hidden?: boolean;
  /** On a wide screen: part of the page, beside the list, instead of floating over it. */
  inline?: boolean;
}) {
  useBackLayer(true, onClear);
  const boxRef = useRef<HTMLDivElement>(null);
  const guard = useTapGuard();
  useEffect(() => {
    if (inline) return;
    const box = boxRef.current!;
    const root = document.documentElement;
    const seen = new ResizeObserver(() => root.style.setProperty('--popup-h', `${box.offsetHeight}px`));
    seen.observe(box);
    return () => {
      seen.disconnect();
      root.style.removeProperty('--popup-h');
    };
  }, [inline]);
  return (
    <div
      ref={boxRef}
      data-popup
      {...guard}
      className={`${inline ? '' : 'fixed inset-x-0 bottom-[calc(104px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[420px] px-5'} ${hidden ? 'invisible' : ''}`}
    >
      <div
        key={ids.join()}
        style={{ maxHeight }}
        className={`overflow-y-auto rounded-[18px] border border-line bg-white px-[18px] shadow-[0_8px_24px_rgba(0,0,0,.12)] ${
          hidden ? '' : 'animate-[rise_.25s_both]'
        }`}
      >
        {ids.map((id) => {
          const mark = questionMark(progress, id);
          return (
            <div key={id} className="border-b border-line last:border-b-0">
              <button
                onClick={() => onOpen(id)}
                className="press-tint relative flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-0 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-snug text-ink">
                    <span className="text-accent">{id}.</span> {QUESTIONS.find((q) => q.id === id)?.question}
                  </span>
                  <span className="mt-1.5 flex items-center">
                    {mark === 'new' ? <span className="text-[13px] text-muted">Not tried</span> : <Medal level={mark} size={20} />}
                  </span>
                </span>
                <ChevronRight size={20} strokeWidth={1.75} className="flex-none text-muted" aria-hidden />
                <span className="sr-only">Go to question page</span>
              </button>
            </div>
          );
        })}
        <div className="sticky bottom-0 -mx-[18px] border-t border-line bg-white">
          <button onClick={onClear} className="press-tint block w-full cursor-pointer border-0 bg-transparent py-2.5 text-center text-sm text-muted">
            Clear selection
          </button>
        </div>
      </div>
    </div>
  );
}
