'use client';

import { startFromButton } from '@/lib/startFromButton';
import { useTapGuard } from '@/lib/useTapGuard';

/**
 * The Start button that rises from the bottom while something is chosen: on the
 * window's page, Categories and the Catechism page. It floats over the page
 * with no bar behind it and names what it starts ("Start · Ten Commandments").
 *
 * Render it outside any animated or transformed element: a transform (even a
 * fade-in that moves) on a parent pins it to that parent instead of the
 * screen, and it ends up below the page.
 */
export function StartBar({
  show,
  label,
  detail,
  onStart,
  inline = false,
}: {
  show: boolean;
  /** After "Start · ". */
  label: string;
  /** The small line under it. */
  detail?: string;
  /** Given where the button folded to (lib/startFromButton.ts); nothing under reduced motion. */
  onStart: (from?: DOMRect) => void;
  /** On a wide screen: part of the page, under the card of picked questions, instead of floating. */
  inline?: boolean;
}) {
  const guard = useTapGuard();
  return (
    <div
      {...guard}
      className={
        inline
          ? `mt-3 ${show ? '' : 'hidden'}`
          : `fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[420px] px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] transition-transform duration-[260ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
              show ? '' : 'translate-y-[140%]'
            }`
      }
    >
      <button
        data-tip="start"
        onClick={(e) => void startFromButton(e.currentTarget).then((from) => from !== null && onStart(from))}
        tabIndex={show ? 0 : -1}
        aria-hidden={!show}
        className="flex h-14 w-full cursor-pointer flex-col items-center justify-center rounded-full border-0 bg-accent leading-tight text-white shadow-[0_8px_24px_rgba(0,0,0,.2)]"
      >
        <span className="text-[17px] font-semibold">Start · {label}</span>
        {detail && <small className="max-w-[290px] truncate text-xs opacity-75">{detail}</small>}
      </button>
    </div>
  );
}
