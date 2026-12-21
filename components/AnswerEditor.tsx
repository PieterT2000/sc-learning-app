'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { replaceWord, splitWord, suggestionsFor } from '@/lib/mishearings';
import { hasMouse } from '@/lib/hasMouse';

const BOX =
  'mt-6 w-full rounded-2xl border-[1.5px] px-4 py-3.5 text-[17px] font-normal leading-[1.6] tracking-normal text-ink';

/** Where in the text a tap landed, so the keyboard opens at that spot. */
function offsetAtPoint(x: number, y: number, box: HTMLElement): number | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  const pos = doc.caretPositionFromPoint?.(x, y);
  const range = pos ? null : document.caretRangeFromPoint?.(x, y);
  const node = pos?.offsetNode ?? range?.startContainer;
  const offset = pos?.offset ?? range?.startOffset ?? 0;
  const span = node?.parentElement?.closest<HTMLElement>('[data-at]');
  if (!span || !box.contains(span)) return null;
  return Number(span.dataset.at) + offset;
}

/**
 * The edit screen's text box. Words that were probably misheard have a dotted
 * underline; tapping one offers the right word in a pop-up under it, without
 * the keyboard. A changed word has a solid underline and can be tapped again,
 * which offers the word that was heard too. Tapping anywhere else opens the
 * keyboard; the bar under the box then has a down arrow (hide keyboard) and Done.
 */
export function AnswerEditor({
  value,
  onChange,
  answer,
  typing,
  onTypingChange,
  onSubmit,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  /** The catechism answer, to choose which words to underline. */
  answer: string;
  typing: boolean;
  onTypingChange: (typing: boolean) => void;
  onSubmit: () => void;
  placeholder: string;
}) {
  // Words changed from the pop-up: token index -> the word that was heard.
  const [changed, setChanged] = useState<Record<number, string>>({});
  const [pop, setPop] = useState<{ i: number; mid: number; top: number } | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Words and the spaces between them, so a swapped word leaves the rest as it was.
  const tokens = value.split(/(\s+)/);

  useEffect(() => {
    if (!typing) return;
    const area = areaRef.current!;
    const at = caretRef.current ?? area.value.length;
    area.focus();
    area.setSelectionRange(at, at);
  }, [typing]);

  useEffect(() => {
    if (!pop) return;
    const close = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setPop(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [pop]);

  const choicesFor = (i: number) => {
    const heard = changed[i];
    const current = splitWord(tokens[i]).core.toLowerCase();
    const options = heard ? [heard, ...suggestionsFor(heard, answer)] : suggestionsFor(tokens[i], answer);
    return options.filter((c) => c.toLowerCase() !== current);
  };

  const choose = (i: number, word: string) => {
    const heard = changed[i] ?? splitWord(tokens[i]).core;
    const next = [...tokens];
    next[i] = replaceWord(tokens[i], word);
    onChange(next.join(''));
    setChanged((c) => {
      const { [i]: _, ...rest } = c;
      return word.toLowerCase() === heard.toLowerCase() ? rest : { ...rest, [i]: heard };
    });
    setPop(null);
  };

  const openPop = (i: number, span: HTMLElement) => {
    if (!choicesFor(i).length) return; // nothing to offer: no empty pop-up
    const wrap = wrapRef.current!.getBoundingClientRect();
    const r = span.getBoundingClientRect();
    setPop({ i, mid: r.left - wrap.left + r.width / 2, top: r.bottom - wrap.top + 10 });
  };

  // Centre the pop-up under the word, kept inside the box, with its arrow on the word.
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!pop || !el) return;
    const left = Math.max(0, Math.min(pop.mid - el.offsetWidth / 2, wrapRef.current!.offsetWidth - el.offsetWidth));
    el.style.left = `${left}px`;
    el.style.setProperty('--arrow', `${pop.mid - left}px`);
  }, [pop]);

  const startTyping = (e: React.MouseEvent) => {
    caretRef.current = offsetAtPoint(e.clientX, e.clientY, boxRef.current!);
    setPop(null);
    onTypingChange(true);
  };

  let at = 0;
  return (
    <div ref={wrapRef} className="relative" onClick={(e) => e.stopPropagation()}>
      {typing ? (
        <>
          <textarea
            ref={areaRef}
            value={value}
            onChange={(e) => {
              setChanged({}); // free typing can move words about
              onChange(e.target.value);
            }}
            onBlur={() => onTypingChange(false)}
            // On a computer Enter submits, as an answer is one paragraph; Shift+Enter still starts a new line.
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || !hasMouse()) return;
              e.preventDefault();
              if (value.trim()) onSubmit();
            }}
            aria-label="Your answer"
            placeholder={placeholder}
            spellCheck={false}
            data-answer-box
            className={`${BOX} block h-[170px] resize-none border-accent bg-white outline-none lg:h-[260px]`}
          />
          {/* With a mouse the session's own Submit stays in view, and there's no keyboard to hide */}
          <div className="mt-2 flex items-center justify-between mouse:hidden">
            <button
              onClick={() => areaRef.current?.blur()}
              aria-label="Hide keyboard"
              className="-ml-[5px] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-accent"
            >
              <ChevronDown size={22} strokeWidth={2.25} aria-hidden />
            </button>
            <button
              onPointerDown={(e) => e.preventDefault()} // keep the keyboard up until it submits
              onClick={onSubmit}
              disabled={!value.trim()}
              className="cursor-pointer rounded-full border-0 bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Done
            </button>
          </div>
        </>
      ) : (
        <div
          ref={boxRef}
          onClick={startTyping}
          role="textbox"
          aria-label="Your answer"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              caretRef.current = null;
              onTypingChange(true);
            }
          }}
          className={`${BOX} max-h-[300px] min-h-[150px] cursor-text overflow-auto border-line bg-white lg:min-h-[240px]`}
        >
          {value.trim() === '' && <span className="text-muted">{placeholder}</span>}
          {tokens.map((t, i) => {
            const start = at;
            at += t.length;
            const kind = changed[i] !== undefined ? 'changed' : suggestionsFor(t, answer).length ? 'misheard' : '';
            if (!kind) return <span key={i} data-at={start}>{t}</span>;
            return (
              <span
                key={i}
                role="button"
                tabIndex={0}
                aria-label={
                  kind === 'misheard'
                    ? `${t}: probably misheard, tap for suggestions`
                    : `${t}: changed from ${changed[i]}, tap for other choices`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  openPop(i, e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  e.stopPropagation();
                  openPop(i, e.currentTarget);
                }}
                className={`cursor-pointer underline decoration-2 underline-offset-4 ${
                  kind === 'misheard' ? 'decoration-accent decoration-dotted' : 'decoration-accent/50'
                } ${pop?.i === i ? 'rounded bg-accent-soft' : ''}`}
              >
                {t}
              </span>
            );
          })}
        </div>
      )}

      {pop && (
        <div
          ref={popRef}
          className="absolute z-10 flex gap-0.5 rounded-xl bg-accent p-1 text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]"
          style={{ top: pop.top }}
        >
          <span className="absolute -top-1.5 left-[var(--arrow)] -ml-1.5 border-[6px] border-t-0 border-transparent border-b-accent" />
          {choicesFor(pop.i).map((c) => (
            <button
              key={c}
              onClick={() => choose(pop.i, c)}
              className="cursor-pointer whitespace-nowrap rounded-[9px] border-0 bg-transparent px-3 py-2 text-[15px] font-semibold text-white hover:bg-white/10"
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
