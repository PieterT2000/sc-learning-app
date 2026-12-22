'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { LEVEL_RANK, type Level } from '@/lib/scoring';
import { MARK_RANK, loadSettings, type CatechismQuestion } from '@/lib/progressStore';
import type { SessionAnswer } from '@/lib/useSessionLog';
import { nextSession } from '@/lib/questionSets';
import { abortSpeech, speak } from '@/lib/tts';
import { loadReports, reportKey, toggleReport } from '@/lib/gradeReport';
import { GradeReports } from './GradeReports';
import { WordChips } from './WordChips';
import { Tap } from './Tap';
import { Medal } from './Medal';
import { DockButton, GradeBar, SESSION_DONE_LINE, SessionRail } from './HandsFreeMode';

const LEVELS: readonly Level[] = ['gold', 'silver', 'bronze', 'none'];
type Filter = Level | 'up' | null;

/** The overall mark went up this session (to a medal, not just to "no grade"). */
const isUp = (a: SessionAnswer) => a.after !== 'none' && MARK_RANK[a.after] > MARK_RANK[a.before];

function Detail({ a, flag }: { a: SessionAnswer; flag: { on: boolean; onToggle: () => void } }) {
  return (
    <>
      <WordChips diffs={a.result.diffs} className="m-0 text-[15px] leading-[1.8]" flag={flag} />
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
  completed,
  onPractiseAgain,
  onNext,
  onDone,
}: {
  title: string;
  questions: CatechismQuestion[];
  answers: SessionAnswer[];
  startedAt: number;
  /** Every question was answered: say so on arrival. */
  completed: boolean;
  /** Given where the tapped button's circle is, which the new session carries on into its circle. */
  onPractiseAgain: (ids: number[], from: DOMRect, via: 'retry-below-gold' | 'retry-ungraded') => void;
  /** Next: the next question, or the next set at the same level (lib/questionSets.ts). */
  onNext: (title: string, ids: number[], from: DOMRect) => void;
  onDone: () => void;
}) {
  const [small, setSmall] = useState(false);
  const [showDetail] = useState(() => loadSettings().feedbackLevel !== 'none');
  const [filter, setFilter] = useState<Filter>(null);
  // Grades flagged in this session or an earlier one, not yet sent.
  const [reports, setReports] = useState(loadReports);
  const flaggedKeys = new Set(reports.map(reportKey));
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const [secs] = useState(() => Math.round((Date.now() - startedAt) / 1000));
  // A second tap on Next for the last question lands here: ignore the bottom buttons briefly.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 600);
    return () => clearTimeout(timer);
  }, []);
  // Stops if they leave the page before it finishes.
  useEffect(() => {
    if (!completed) return;
    speak(SESSION_DONE_LINE);
    return abortSpeech;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  // Leaving: the page sinks and fades before the next screen takes over. For a retry,
  // the bottom bar stays (the session has the same one) and the tapped button's circle
  // turns plain blue and stays put: the session carries it on into its loader ring,
  // as with Home's Jump in.
  const pageRef = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const leave = (then: () => void, keep?: HTMLElement) => {
    if (!ready || leaving.current) return;
    leaving.current = true;
    const page = pageRef.current;
    const dock = dockRef.current;
    if (!page || !dock || matchMedia('(prefers-reduced-motion: reduce)').matches) return then();
    const opts: KeyframeAnimationOptions = { duration: 240, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' };
    const sink = [{}, { opacity: 0, transform: 'translateY(16px)' }];
    if (!keep) {
      page.animate(sink, opts).finished.then(then);
      return;
    }
    [...page.children].filter((el) => el !== dock).forEach((el) => el.animate(sink, opts));
    [...dock.children].filter((el) => el !== keep).forEach((el) => el.animate([{}, { opacity: 0 }], opts));
    keep.animate([{}, { color: 'rgba(0,0,0,0)' }], opts); // its label
    const circle = keep.firstElementChild as HTMLElement;
    [...circle.children].forEach((el) => el.animate([{}, { opacity: 0 }], opts));
    circle
      .animate([{}, { backgroundColor: '#3d5a80', borderColor: '#3d5a80' }], opts)
      .finished.then(then);
  };
  const retry = (ids: number[], via: 'retry-below-gold' | 'retry-ungraded') => (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget;
    leave(() => onPractiseAgain(ids, (btn.firstElementChild ?? btn).getBoundingClientRect(), via), btn);
  };
  const next = questions.length ? nextSession(title, questions.map((q) => q.id)) : null;
  const goNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget;
    if (next) leave(() => onNext(next.title, next.ids, (btn.firstElementChild ?? btn).getBoundingClientRect()), btn);
  };

  // Questions skipped or never reached count as ungraded: in the ungraded count and list, and both retry buttons.
  const answeredIds = new Set(answers.map((a) => a.question.id));
  const unanswered = questions.filter((q) => !answeredIds.has(q.id));
  const unansweredIds = unanswered.map((q) => q.id);
  const count = (l: Level) => answers.filter((a) => a.result.level === l).length + (l === 'none' ? unanswered.length : 0);
  const improved = answers.filter(isUp);
  const toReview = answers
    .filter((a) => a.result.level !== 'gold')
    .sort((a, b) => LEVEL_RANK[a.result.level] - LEVEL_RANK[b.result.level]);
  const ungradedIds = [...answers.filter((a) => a.result.level === 'none').map((a) => a.question.id), ...unansweredIds];
  const belowGoldIds = [...answers.filter((a) => a.result.level !== 'gold').map((a) => a.question.id), ...unansweredIds];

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

  // After a moment (once the opening animation is done) the medals move up on
  // their own to make room for the answers to review.
  useEffect(() => {
    const timer = setTimeout(() => moveTo(true), 2200);
    return () => clearTimeout(timer);
  }, []);

  // --- opening animation ---------------------------------------------------------
  // The title, progress bar and bottom bar sit where the session's did, so they stay
  // put: the bar ripples once, "Session complete" rises, the medals pop in one by one
  // as their numbers count up, then the figures below fade in. Times are ms from opening.
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const medalsRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const [tally, setTally] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0));

  useLayoutEffect(() => {
    if (tally === 1) return; // reduced motion
    const made: Animation[] = [];
    const run = (el: Element | null | undefined, frames: Keyframe[], duration: number, delay: number, easing = 'cubic-bezier(.45,0,.2,1)') =>
      el && made.push(el.animate(frames, { duration, delay, easing, fill: 'backwards' }));
    // Fades give only a starting opacity, so each ends at its own (disabled buttons and empty figures are faded).
    const rise = [{ opacity: 0, transform: 'translateY(14px)' }, { transform: 'none' }];
    const pop = 'cubic-bezier(.3,1.5,.5,1)';

    run(h1Ref.current, [{ opacity: 0 }, {}], 260, 0);
    const segs = [...(barRef.current?.children[0]?.children ?? [])];
    const step = Math.min(30, 450 / segs.length);
    segs.forEach((el, i) =>
      run(el, [{ transform: 'none' }, { transform: 'translateY(-4px) scaleY(1.8)', offset: 0.4 }, { transform: 'none' }], 380, 100 + i * step)
    );
    run(doneRef.current, [{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { transform: 'none' }], 420, 150);
    [...(medalsRef.current?.children ?? [])].forEach((el, i) =>
      run(el, [{ opacity: 0, transform: 'scale(.4)' }, { transform: 'scale(1.06)', offset: 0.7 }, { transform: 'none' }], 460, 350 + i * 90, pop)
    );
    run(statsRef.current, rise, 380, 800);
    run(hintRef.current, [{ opacity: 0 }, {}], 320, 950);
    [...(dockRef.current?.children ?? [])].forEach((el, i) =>
      run(el, [{ opacity: 0, transform: 'translateY(10px) scale(.85)' }, { transform: 'none' }], 340, 250 + i * 70, pop)
    );

    // The medal counts run up from 0 alongside their pop.
    let frame = 0;
    const start = performance.now() + 400;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 700));
      setTally(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      made.forEach((a) => a.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // From the list beside the page: show that question's answer in the list, opened, scrolled to.
  // Gold answers aren't in the list until Gold is picked.
  const showQuestion = (id: number) => {
    const a = answers.find((x) => x.question.id === id);
    setFilter(a?.result.level === 'gold' ? 'gold' : null);
    setRevealed((s) => new Set(s).add(id));
    moveTo(true);
    setTimeout(() => document.getElementById(`review-q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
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

  // empty: greyed out (the improved figure only; medals stay in full colour at 0).
  const tile = (selected: boolean, empty = false) =>
    `cursor-pointer rounded-xl border-0 transition-[background-color,opacity,transform,filter] duration-200 disabled:cursor-default ${
      selected ? 'bg-accent-soft' : 'bg-transparent'
    } ${empty ? 'opacity-20' : filter && !selected ? 'opacity-40' : ''}`;

  const list = filter === null ? toReview : filter === 'up' ? improved : answers.filter((a) => a.result.level === filter);
  const unansweredList = filter === null || filter === 'none' ? unanswered : [];

  return (
    // Laid out as the session was, its list of questions in the same place, now with every medal.
    <div className="fixed inset-0 z-10 bg-page lg:flex lg:justify-center lg:gap-12 lg:px-10">
      {questions.length > 1 && <SessionRail questions={questions} given={new Map(answers.map((a) => [a.question.id, a.result.level]))} onPick={showQuestion} />}
      <div ref={pageRef} className="relative mx-auto flex h-full max-w-[420px] flex-col lg:mx-0 lg:max-w-[640px] lg:flex-1">
        <div className="flex-none px-[22px] pt-4">
          <h1 ref={h1Ref} className="mb-3.5 truncate text-[19px] font-semibold text-ink">{title}</h1>
          <div ref={barRef}>
            <GradeBar questions={questions} given={new Map(answers.map((a) => [a.question.id, a.result.level]))} />
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={topRef}
            {...swipe}
            className={`touch-none px-[22px] ${
              small ? 'flex-none border-b border-line pb-2 pt-1' : 'flex flex-1 flex-col justify-center'
            }`}
          >
            <h2 ref={doneRef} className={`text-center font-semibold text-ink ${small ? 'mt-2 text-[17px]' : 'mb-9 text-[28px]'}`}>
              <span data-flip className="inline-block">
                Session complete
              </span>
            </h2>
            <div ref={medalsRef} className={`grid ${small ? 'mt-1 grid-cols-4 gap-1' : 'grid-cols-2 gap-x-2.5 gap-y-[30px]'}`}>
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
                      {Math.round(n * tally)}
                    </b>
                  </button>
                );
              })}
            </div>

            <div
              ref={statsRef}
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

            <p ref={hintRef} className={`text-center text-muted ${small ? 'mt-0.5' : 'mt-6'}`}>
              <span data-flip className={`inline-block ${small ? 'text-xs' : 'text-[15px]'}`}>
                <Tap /> a medal to filter
              </span>
            </p>
          </div>

          {small && (
            <div
              ref={listRef}
              {...swipe}
              className="min-h-0 flex-1 animate-rise overflow-y-auto motion-reduce:animate-none px-[22px] pb-5 pt-1 [scrollbar-width:none]"
            >
              <GradeReports reports={reports} onChange={setReports} />
              {!showDetail && list.length + unansweredList.length > 0 && (
                <p className="pt-3 text-center text-xs text-muted"><Tap /> a question to see its answer</p>
              )}
              {[...list, ...unansweredList].map((item) => {
                const a = 'result' in item ? item : null;
                const q = a ? a.question : (item as CatechismQuestion);
                const id = q.id;
                const head = (
                  <>
                    <div className="mb-2 flex items-center gap-2.5 text-[13px] text-muted">
                      <Medal level={a?.result.level ?? 'none'} size={22} up={!!a && isUp(a)} />
                      Question {id}
                      {!a && <span className="ml-auto">Not answered</span>}
                      {a && filter === 'up' && (
                        <span className="ml-auto flex items-center gap-[5px]">
                          <Medal level={a.before} size={16} /> → <Medal level={a.after} size={20} />
                        </span>
                      )}
                    </div>
                    <p className="mb-2.5 text-[15px] font-semibold leading-snug text-ink">{q.question}</p>
                  </>
                );
                const report = a && { questionId: id, transcript: a.transcript, level: a.result.level, typed: a.typed };
                const detail = a && report ? (
                  <Detail a={a} flag={{ on: flaggedKeys.has(reportKey(report)), onToggle: () => setReports(toggleReport(report)) }} />
                ) : (
                  <div className="border-l-[3px] border-line py-1 pl-3 text-sm leading-relaxed text-[#444]">{q.answer}</div>
                );
                return (
                  <div key={id} id={`review-q-${id}`} className="scroll-mt-2 border-b border-line pb-[18px] pt-4">
                    {showDetail ? (
                      head
                    ) : (
                      // With feedback off the answer stays hidden until its question is tapped.
                      <button
                        type="button"
                        aria-expanded={revealed.has(id)}
                        onClick={() => setRevealed((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set(s).add(id)))}
                        className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left"
                      >
                        {head}
                      </button>
                    )}
                    {(showDetail || revealed.has(id)) && detail}
                  </div>
                );
              })}
              {filter === null && !list.length && !unansweredList.length && (
                <p className="pt-6 text-center text-[15px] text-muted">
                  {answers.length ? 'Every answer was gold.' : 'No questions were answered.'}
                </p>
              )}
            </div>
          )}
        </div>

        <div ref={dockRef} className="relative z-[5] flex flex-none items-start justify-around px-[18px] pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-5 lg:px-20 before:absolute before:inset-y-0 before:-left-[100vw] before:-right-[100vw] before:-z-10 before:border-t before:border-line before:bg-card">
          <DockButton label="Exit" onClick={() => leave(onDone)}>
            <X size={22} strokeWidth={2.25} aria-hidden />
          </DockButton>
          <DockButton label="Retry silver and below" primary wide disabled={!belowGoldIds.length} onClick={retry(belowGoldIds, 'retry-below-gold')}>
            <span className="flex">
              {(['silver', 'bronze', 'none'] as const).map((l, i) => (
                <span
                  key={l}
                  className={`medal-${l} inline-block h-5 w-5 rounded-full shadow-[0_0_0_1.5px_#fff] ${i ? '-ml-[7px]' : ''}`}
                />
              ))}
            </span>
          </DockButton>
          <DockButton label="Retry ungraded" wide disabled={!ungradedIds.length} onClick={retry(ungradedIds, 'retry-ungraded')}>
            <Medal level="none" size={20} />
          </DockButton>
          <DockButton
            label={
              <>
                Next
                {/* What Next starts; it takes the button's colour, so it fades with the label on leaving. */}
                {next && <span className="line-clamp-2 text-[10px] opacity-80">{next.title}</span>}
              </>
            }
            wide
            disabled={!next}
            onClick={goNext}
          >
            <ArrowRight size={22} strokeWidth={2.25} aria-hidden />
          </DockButton>
        </div>
      </div>
    </div>
  );
}
