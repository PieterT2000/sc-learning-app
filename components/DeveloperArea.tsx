'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useBackLayer } from '@/lib/useBackLayer';
import { saveFile } from '@/lib/saveFile';
import { gradeAnswer, LEVEL_LABELS, type Level } from '@/lib/scoring';
import seed from '@/lib/seed.json';
import samplesJson from '@/lib/gradingSamples.json';
import { MARK_STYLE, MARK_ORDER } from './markStyles';
import { WordChips } from './WordChips';

/**
 * The developer area: reviewers grade sample spoken answers by hand, to decide how the app should grade.
 * Each grade is saved on this device as it is submitted, and exported as a JSON file to send on.
 */
type Sample = { id: string; questionId: number; kind: string; said: string };
type Review = { grade: Level; note: string; reviewer: string; at: string };
type Saved = { reviewer: string; reviews: Record<string, Review> };

const samples = samplesJson as Sample[];
const questions = new Map(seed.map((q) => [q.id, q]));
const STORAGE_KEY = 'catechesis-grading-review-v1';
const GRADES = MARK_ORDER.filter((m): m is Level => m !== 'new');
const appGrades = new Map<string, Level>();
const appGrade = (s: Sample) => {
  if (!appGrades.has(s.id)) appGrades.set(s.id, gradeAnswer({ id: s.questionId }, s.said).level);
  return appGrades.get(s.id)!;
};
const numberInQuestion = (s: Sample) => samples.filter((x) => x.questionId === s.questionId).indexOf(s) + 1;

function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '');
    if (saved && typeof saved.reviewer === 'string' && saved.reviews) return saved;
  } catch {}
  return { reviewer: '', reviews: {} };
}

function exportReviews(saved: Saved) {
  const results = samples
    .filter((s) => saved.reviews[s.id])
    .map((s) => {
      const r = saved.reviews[s.id];
      return {
        sampleId: s.id,
        questionId: s.questionId,
        kind: s.kind,
        said: s.said,
        reviewerGrade: r.grade,
        appGrade: appGrade(s),
        note: r.note,
        reviewer: r.reviewer,
        reviewedAt: r.at,
      };
    });
  const file = { reviewer: saved.reviewer, exportedAt: new Date().toISOString(), reviewed: results.length, total: samples.length, results };
  const name = `grading-review-${saved.reviewer.trim().replace(/\s+/g, '-').toLowerCase() || 'reviewer'}-${new Date().toISOString().slice(0, 10)}.json`;
  saveFile(new File([JSON.stringify(file, null, 2)], name, { type: 'application/json' })).catch(() => {}); // closing the share menu is not an error
}

/** A back arrow and title, as on the Settings page. */
function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="-ml-3 flex h-10 items-center gap-1.5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="press-icon flex h-11 w-11 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-accent"
      >
        <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
      </button>
      <h1 className="text-xl font-semibold text-ink">{title}</h1>
    </div>
  );
}
const primary = 'h-[50px] w-full cursor-pointer rounded-[14px] border-0 bg-accent text-base font-medium text-white disabled:opacity-40';
const secondary = 'h-[50px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-accent bg-white text-base font-medium text-accent disabled:opacity-40';
const label = 'text-[12px] uppercase tracking-[1.2px] text-muted';

function GradeTag({ level, prefix }: { level: Level; prefix: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${MARK_STYLE[level].tile}`}>
      {prefix} {LEVEL_LABELS[level]}
    </span>
  );
}

export function DeveloperArea({ onBack }: { onBack: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [view, setView] = useState<'summary' | 'review' | 'name'>('summary');
  const [index, setIndex] = useState(0);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState<Level | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    const s = load();
    setSaved(s);
    setName(s.reviewer);
    if (!s.reviewer) setView('name');
  }, []);

  const sample = samples[index];
  const review = saved?.reviews[sample?.id];
  // Show what was saved when coming to a sample, and start each one at the top.
  useEffect(() => {
    setGrade(review?.grade ?? null);
    setNote(review?.note ?? '');
    if (view === 'review') window.scrollTo(0, 0);
  }, [sample?.id, review, view]);
  // Back on the summary, show the sample last looked at.
  useEffect(() => {
    if (view === 'summary') document.getElementById(`sample-${samples[index]?.id}`)?.scrollIntoView({ block: 'center' });
  }, [view, index]);

  // The phone's back gesture leaves a review or the name form for the summary, as the back arrow does.
  useBackLayer(saved !== null && !!saved.reviewer && view !== 'summary', () => setView('summary'));

  const graded = useMemo(() => (sample ? gradeAnswer({ id: sample.questionId }, sample.said) : null), [sample]);

  // Keys while reviewing (set below, where its actions are): 1 to 4 pick a grade, Enter submits, ← and → move.
  const onKey = useRef<((e: KeyboardEvent) => void) | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      onKey.current?.(e);
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  onKey.current = null;

  if (!saved) return null;

  const persist = (next: Saved) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSaved(next);
  };
  const done = samples.filter((s) => saved.reviews[s.id]).length;
  const firstUnreviewed = samples.findIndex((s) => !saved.reviews[s.id]);
  const open = (i: number) => {
    setIndex(Math.max(0, Math.min(samples.length - 1, i)));
    setView('review');
  };

  if (view === 'name') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          persist({ ...saved, reviewer: name.trim() });
          setView('summary');
        }}
      >
        <Header title="Developer area" onBack={saved.reviewer ? () => setView('summary') : onBack} />
        <p className="mt-4 text-[15px] leading-relaxed text-[#444]">
          Grade {samples.length} sample spoken answers by hand, to help decide how the app should grade. Your grades are saved on this device as you
          go, so you can stop and carry on later. When you are done, export them and send the file on.
        </p>
        <label className="mt-5 block text-sm font-medium text-ink" htmlFor="reviewer">
          Your name
        </label>
        <input
          id="reviewer"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          className="mt-1.5 h-12 w-full rounded-xl border border-line bg-white px-3 text-base text-ink"
        />
        <button type="submit" disabled={!name.trim()} className={`${primary} mt-4`}>
          {saved.reviewer ? 'Save name' : 'Start'}
        </button>
      </form>
    );
  }

  const progress = (
    <>
      <div className="mt-4 flex items-center justify-between text-[13px] text-muted">
        <span>
          {done} of {samples.length} reviewed
        </span>
        <button onClick={() => setView('name')} className="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent">
          {saved.reviewer} · change
        </button>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e4e1da]">
        <div className="h-full bg-accent" style={{ width: `${(done / samples.length) * 100}%` }} />
      </div>
    </>
  );

  if (view === 'summary') {
    return (
      // On a wide screen: the progress and buttons on the left, the samples in two columns on the right.
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-x-16">
        <div className="lg:sticky lg:top-10">
        <Header title="Developer area" onBack={onBack} />
        <p className="mt-1 text-[13px] text-muted">Grading review</p>
        {progress}
        <div className="mt-5 space-y-2">
          <button onClick={() => open(firstUnreviewed === -1 ? 0 : firstUnreviewed)} className={primary}>
            {done === 0 ? 'Start reviewing' : firstUnreviewed === -1 ? 'Review again' : 'Continue reviewing'}
          </button>
          <button onClick={() => exportReviews(saved)} disabled={done === 0} className={secondary}>
            Export my grades ({done})
          </button>
        </div>
        {done === samples.length && <p className="mt-3 text-[15px] text-ink">All done. Thank you! Export your grades and send the file on.</p>}
        </div>

        <div>
        <h2 className="mt-7 text-[11px] uppercase tracking-[1.2px] text-muted lg:mt-3">Summary</h2>
        <ul className="mt-1 lg:grid lg:grid-cols-2 lg:gap-x-8">
          {samples.map((s, i) => {
            const r = saved.reviews[s.id];
            return (
              <li key={s.id} id={`sample-${s.id}`}>
                <button onClick={() => open(i)} className="press-tint w-full cursor-pointer border-0 border-b border-solid border-line bg-transparent py-3 text-left">
                  <span className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-ink">
                      Q{s.questionId} · {numberInQuestion(s)}
                    </span>
                    <span className="ml-auto flex gap-1.5">
                      {r ? (
                        <>
                          <GradeTag level={r.grade} prefix="You:" />
                          <GradeTag level={appGrade(s)} prefix="App:" />
                        </>
                      ) : (
                        <span className="text-[12px] text-muted">Not reviewed</span>
                      )}
                    </span>
                  </span>
                  <span className="mt-1 line-clamp-2 block text-[14px] leading-snug text-[#444]">&ldquo;{s.said}&rdquo;</span>
                  {r?.note && <span className="mt-1 block text-[13px] italic text-muted">{r.note}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        </div>
      </div>
    );
  }

  if (!sample || !graded) return null;

  const q = questions.get(sample.questionId)!;
  const ofQuestion = samples.filter((s) => s.questionId === sample.questionId).length;
  const submit = () => {
    if (!grade) return;
    const next: Saved = {
      ...saved,
      reviews: { ...saved.reviews, [sample.id]: { grade, note: note.trim(), reviewer: saved.reviewer, at: new Date().toISOString() } },
    };
    persist(next);
    // On to the next answer not yet reviewed, or back to the summary when there are none.
    const after = samples.findIndex((s, i) => i > index && !next.reviews[s.id]);
    const any = samples.findIndex((s) => !next.reviews[s.id]);
    if (after !== -1) setIndex(after);
    else if (any !== -1) setIndex(any);
    else setView('summary');
  };
  const nav = 'h-11 flex-1 cursor-pointer rounded-xl border border-line bg-white text-[15px] text-ink disabled:opacity-40';
  onKey.current = (e) => {
    const g = GRADES[Number(e.key) - 1];
    if (g) setGrade(g);
    else if (e.key === 'Enter' && !(e.target as Element).closest('button')) submit();
    else if (e.key === 'ArrowLeft') open(index - 1);
    else if (e.key === 'ArrowRight') open(index + 1);
    else return;
    e.preventDefault();
  };

  return (
    <div>
      <Header title="Grading review" onBack={() => setView('summary')} />
      {progress}

      {/* On a wide screen: the answer on the left, grading it on the right. */}
      <div className="lg:mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-12">
      <section className="mt-5 rounded-2xl bg-card p-4 lg:mt-0 lg:p-6">
        <p className={label}>
          Q{q.id} · answer {numberInQuestion(sample)} of {ofQuestion}
        </p>
        <h2 className="mt-1 text-[17px] font-semibold leading-snug text-ink">{q.question}</h2>
        <p className={`${label} mt-3`}>Catechism answer</p>
        <p className="mt-0.5 text-[15px] leading-relaxed text-[#444]">{q.answer}</p>
        <p className={`${label} mt-3`}>Spoken answer</p>
        <p className="mt-0.5 text-[15px] leading-relaxed text-ink">&ldquo;{sample.said}&rdquo;</p>
        <WordChips diffs={graded.diffs} info={false} className="mt-3 rounded-xl bg-white p-3 text-[14px] leading-[1.8]" />
      </section>

      <div>
      <p className="mt-5 text-sm font-medium text-ink lg:mt-0">What grade should this answer get?</p>
      <div className="mt-2 grid grid-cols-4 gap-2" role="radiogroup" aria-label="Your grade">
        {GRADES.map((g) => (
          <button
            key={g}
            role="radio"
            aria-checked={grade === g}
            onClick={() => setGrade(g)}
            className={`h-11 cursor-pointer rounded-xl text-[14px] font-semibold ${
              grade === g ? `${MARK_STYLE[g].tile} border-2 border-ink` : 'border border-line bg-white text-ink'
            }`}
          >
            {LEVEL_LABELS[g]}
          </button>
        ))}
      </div>
      {grade && (
        <p className="mt-3 text-[15px] text-ink">
          The app gives <strong className={MARK_STYLE[graded.level].text}>{LEVEL_LABELS[graded.level]}</strong>
          {grade === graded.level ? ', the same as you.' : '.'}
        </p>
      )}
      <label className="mt-4 block text-sm font-medium text-ink" htmlFor="note">
        Note <span className="font-normal text-muted">(optional)</span>
      </label>
      <textarea
        id="note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        // 16px: smaller, and an iPhone zooms the page in when the box is tapped.
        className="mt-1.5 w-full rounded-xl border border-line bg-white p-3 text-base text-ink"
      />
      <button onClick={submit} disabled={!grade} className={`${primary} mt-3`}>
        Submit
      </button>

      <div className="mt-4 flex gap-2">
        <button onClick={() => open(index - 1)} disabled={index === 0} className={nav}>
          ← Previous
        </button>
        <button onClick={() => open(index + 1)} disabled={index === samples.length - 1} className={nav}>
          Next →
        </button>
      </div>
      <label className="mt-3 flex items-center gap-2 text-[14px] text-muted">
        Go to question
        <select
          value={sample.questionId}
          onChange={(e) => open(samples.findIndex((s) => s.questionId === Number(e.target.value)))}
          className="h-9 rounded-lg border border-line bg-white px-2 text-ink"
        >
          {[...new Set(samples.map((s) => s.questionId))].map((id) => (
            <option key={id} value={id}>
              Q{id}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-4 hidden text-[13px] text-muted mouse:block">Keys: 1 to 4 pick a grade, Enter submits, ← and → move between answers.</p>
      </div>
      </div>
    </div>
  );
}
