'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import seed from '@/lib/seed.json';
import { extensionForMimeType, getSupportedMimeType } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG } from '@/lib/handsFreeConfig';
import { LEVEL_LABELS, gradeAnswer, hardWordsFor, type Grade, type Level } from '@/lib/scoring';
import type { HintMode } from '@/lib/stt/hints';
import type { ProviderId, ProviderInfo, ProviderResult } from '@/lib/stt/providers';

/**
 * Speech-to-text lab: record (or upload) one answer, send it to several services at once
 * and see what each heard and how the app would grade it. Not linked from the app;
 * open /dev/stt. The scoreboard adds up every run so the best service shows itself.
 */

type Provider = ProviderInfo & { configured: boolean };
interface Run {
  at: number;
  questionId: number;
  /** Older runs were saved with true (the old words) or false (nothing). */
  hints: HintMode | boolean;
  /** Runs saved without `text` keep the grade they had. */
  items: Array<{ id: ProviderId; level: Level | null; text?: string; ms: number; error: boolean }>;
}

const QUESTIONS = seed as Array<{ id: number; question: string; answer: string }>;
const STORAGE_KEY = 'sttLabRuns';
// Ticked to begin with: the live app's service and the ones that might replace it.
const COMPARED = new Set<ProviderId>(['openai-gpt-transcribe', 'cloudflare-whisper', 'azure-gb']);
const HINTS: Array<[HintMode, string]> = [
  ['answer', 'The whole answer (as the app does)'],
  ['words', 'Old words'],
  ['none', 'Nothing'],
];
const hintMode = (hints: Run['hints']): HintMode => (hints === true ? 'words' : hints === false ? 'none' : hints);
const BADGE: Record<Level, string> = {
  none: 'bg-level-none text-white',
  bronze: 'bg-level-bronze text-white',
  silver: 'bg-level-silver text-ink',
  gold: 'bg-level-gold text-ink',
};
// Answers full of old words, which speech-to-text gets wrong most often.
const OLD_WORDS: Array<[number, string]> = [
  [18, 'whereinto, estate, want of'],
  [85, 'requireth, whereby, communicateth'],
  [33, 'wherein, pardoneth, accepteth'],
  [87, 'whereby, doth, endeavour'],
  [94, 'wherein, doth, ingrafting'],
  [55, 'forbiddeth, whereby, maketh'],
  [69, 'forbiddeth, tendeth, thereunto'],
  [53, 'thou shalt, taketh'],
  [15, 'whereby, estate, wherein'],
  [30, 'applieth, thereby'],
  [35, 'whereby, unto'],
  [14, 'want of, unto'],
];

export default function SttLab() {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [off, setOff] = useState(false);
  const [chosen, setChosen] = useState<Set<ProviderId>>(new Set());
  const [questionId, setQuestionId] = useState(18);
  const [hints, setHints] = useState<HintMode>('answer');
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [heard, setHeard] = useState<{ questionId: number; results: ProviderResult[] } | null>(null);
  const [soundAlikes, setSoundAlikes] = useState(true);
  // Counts the switches since the last recording, so each one is announced even when the grade stays the same.
  const [regrades, setRegrades] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const question = QUESTIONS.find((q) => q.id === questionId);
  const hintWords = useMemo(() => hardWordsFor(questionId), [questionId]);

  useEffect(() => {
    fetch('/api/dev/stt')
      .then(async (res) => {
        if (!res.ok) return setOff(true);
        const data = (await res.json()) as { providers: Provider[] };
        setProviders(data.providers);
        setChosen(new Set(data.providers.filter((p) => p.configured && COMPARED.has(p.id)).map((p) => p.id)));
      })
      .catch(() => setOff(true));
    try {
      setRuns(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
    } catch {
      /* start with an empty scoreboard */
    }
  }, []);

  const send = useCallback(
    async (blob: Blob, name: string) => {
      setBusy(true);
      setError('');
      try {
        const form = new FormData();
        form.append('audio', blob, name);
        form.append('questionId', String(questionId));
        form.append('providers', [...chosen].join(','));
        form.append('hints', hints);
        const res = await fetch('/api/dev/stt', { method: 'POST', body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `The lab answered ${res.status}.`);
        const results = data.results as ProviderResult[];
        setHeard({ questionId, results });
        setRegrades(0);
        const run: Run = {
          at: Date.now(),
          questionId,
          hints,
          items: results.map((g) => ({
            id: g.id,
            level: g.error ? null : gradeAnswer({ id: questionId }, g.text).level,
            text: g.text,
            ms: g.ms,
            error: !!g.error,
          })),
        };
        setRuns((prev) => {
          const next = [...prev, run].slice(-500);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [questionId, chosen, hints]
  );

  // The recorder's callback outlives the render it was made in, so it goes through a ref to see the latest choices.
  const sendRef = useRef(send);
  sendRef.current = send;
  const takeClip = useCallback((blob: Blob, name: string) => {
    setClip((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { blob, name, url: URL.createObjectURL(blob) };
    });
    void sendRef.current(blob, name);
  }, []);

  async function startRecording() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedMimeType();
      // The same format and bitrate as the app, so the lab hears what the app would send.
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: HANDS_FREE_CONFIG.audioBitsPerSecond,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = recorder.mimeType || mimeType || 'audio/webm';
        takeClip(new Blob(chunks, { type }), `lab.${extensionForMimeType(type)}`);
      };
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (err) {
      setError(`Can't use the microphone: ${err instanceof Error ? err.message : err}`);
    }
  }

  function stopRecording() {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    recorderRef.current?.stop();
  }

  function toggle(id: ProviderId) {
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function switchSoundAlikes() {
    setSoundAlikes((on) => !on);
    setRegrades((n) => n + 1);
  }

  function clearRuns() {
    localStorage.removeItem(STORAGE_KEY);
    setRuns([]);
  }

  /** The next question in the list of old words, going round. */
  function nextOldWords() {
    const at = OLD_WORDS.findIndex(([id]) => id === questionId);
    setQuestionId(OLD_WORDS[(at + 1) % OLD_WORDS.length][0]);
  }

  if (off) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-xl font-bold">Speech-to-text lab</h1>
        <p className="mt-2 text-muted">
          The lab is off on this site. It runs on your own machine (npm run dev), or on a deployment with STT_LAB=1 set.
        </p>
      </main>
    );
  }
  if (!providers) return <main className="p-6 text-muted">Loading…</main>;

  const missing = [...new Set(providers.filter((p) => !p.configured).map((p) => p.vendor))];
  const ready = chosen.size > 0 && !recording && !busy;

  return (
    <main className="flex flex-col gap-3 p-3 text-sm lg:h-dvh lg:overflow-hidden">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-lg font-semibold">Speech lab</h1>
        <fieldset className="flex min-w-0 flex-1 basis-[36rem] flex-wrap gap-x-4 gap-y-1">
          <legend className="sr-only">Services</legend>
          {providers
            .filter((p) => p.configured)
            .map((p) => (
              <label key={p.id} className="flex items-center gap-1.5" title={p.price}>
                <input type="checkbox" checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
                {p.label}
              </label>
            ))}
        </fieldset>
        {missing.length > 0 && (
          <span className="text-xs text-muted" title={`Add to .env.local, then refresh: ${missing.map((v) => KEY_NAMES[v]).join(', ')}`}>
            Not set up: {missing.join(', ')}
          </span>
        )}
        <label className="flex items-center gap-2">
          Tell it beforehand
          <select className="rounded-lg border border-line bg-page p-1.5" value={hints} onChange={(e) => setHints(e.target.value as HintMode)}>
            {HINTS.map(([mode, name]) => (
              <option key={mode} value={mode}>{name}</option>
            ))}
          </select>
        </label>
        <button type="button" role="switch" aria-checked={soundAlikes} onClick={switchSoundAlikes} className="flex items-center gap-2 lg:ml-auto">
          Forgive near misses
          <span className={`relative h-6 w-10 rounded-full transition-colors ${soundAlikes ? 'bg-accent' : 'bg-line'}`}>
            <span className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${soundAlikes ? 'translate-x-4' : ''}`} />
          </span>
          <span className="w-6 text-left font-bold">{soundAlikes ? 'On' : 'Off'}</span>
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className={`${panel} flex min-h-0 flex-col gap-3`}>
          <div className="flex items-center gap-2">
            <label htmlFor="lab-question" className="sr-only">Question</label>
            <select
              id="lab-question"
              className="min-w-0 flex-1 rounded-lg border border-line bg-page p-2"
              value={questionId}
              onChange={(e) => setQuestionId(Number(e.target.value))}
            >
              <optgroup label="Full of old words">
                {OLD_WORDS.map(([id, words]) => (
                  <option key={id} value={id}>
                    {id}. {words}
                  </option>
                ))}
              </optgroup>
              <optgroup label="All the others">
                {QUESTIONS.filter((q) => !OLD_WORDS.some(([id]) => id === q.id)).map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.id}. {q.question}
                  </option>
                ))}
              </optgroup>
            </select>
            <button onClick={nextOldWords} className="rounded-full border border-line px-4 py-2">
              Next
            </button>
          </div>
          {question && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <h2 className="text-muted">
                {question.id}. {question.question}
              </h2>
              <p data-answer className={`mt-1 leading-relaxed ${question.answer.length > 450 ? 'text-base' : 'text-xl'}`}>
                {question.answer}
              </p>
              {hints === 'words' && hintWords.length > 0 && (
                <p className="mt-2 text-xs text-muted">Told to listen for: {hintWords.join(', ')}</p>
              )}
            </div>
          )}
          {/* The space on the left keeps Record clear of the badge Next.js shows in development. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:pl-10">
            {recording ? (
              <button onClick={stopRecording} className="rounded-full bg-diff-bad px-6 py-2.5 font-bold text-white">
                Stop and send ({seconds}s)
              </button>
            ) : (
              <button onClick={startRecording} disabled={!ready} className="rounded-full bg-accent px-6 py-2.5 font-bold text-white disabled:opacity-40">
                {busy ? 'Sending…' : 'Record'}
              </button>
            )}
            {clip && !recording && (
              <button onClick={() => void send(clip.blob, clip.name)} disabled={!ready} className="underline disabled:opacity-40">
                Send it again
              </button>
            )}
            <label className={`cursor-pointer underline ${ready ? '' : 'pointer-events-none opacity-40'}`}>
              Send a file
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) takeClip(file, file.name);
                  e.target.value = '';
                }}
              />
            </label>
            {clip && <audio controls src={clip.url} className="h-8 min-w-0 flex-1 basis-40" />}
          </div>
          {error && <p role="alert" className="text-diff-bad">{error}</p>}
        </section>

        <div className="flex min-h-0 flex-col gap-3">
          <section className={`min-h-0 flex-1 overflow-y-auto ${busy ? 'opacity-50' : ''}`} aria-label="Results">
            {heard ? (
              <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
                {heard.results.map((item) => (
                  <ResultCard
                    key={item.id}
                    item={item}
                    questionId={heard.questionId}
                    soundAlikes={soundAlikes}
                    regrades={regrades}
                    label={providers.find((p) => p.id === item.id)?.label ?? item.id}
                  />
                ))}
              </div>
            ) : (
              <p className={`${panel} text-muted`}>Press Record and read the answer aloud. What each service heard shows here.</p>
            )}
          </section>
          <Scoreboard runs={runs} soundAlikes={soundAlikes} providers={providers} onClear={clearRuns} />
        </div>
      </div>
    </main>
  );
}

const KEY_NAMES: Record<ProviderInfo['vendor'], string> = {
  Azure: 'AZURE_SPEECH_KEY',
  Cloudflare: 'npx wrangler login',
  Groq: 'GROQ_API_KEY',
  OpenAI: 'OPENAI_API_KEY',
};

const panel = 'rounded-2xl border border-line bg-card p-3';

/** Each run of words that didn't match: what was heard, and what the answer has there. */
function mismatches(grade: Grade): Array<{ heard: string; meant: string }> {
  const gaps: Array<{ heard: string; meant: string }> = [];
  let open = false;
  for (const d of grade.diffs) {
    if (d.op === 0) {
      open = false;
      continue;
    }
    if (!open) gaps.push({ heard: '', meant: '' });
    open = true;
    const gap = gaps[gaps.length - 1];
    const side = d.op === 1 ? 'heard' : 'meant';
    gap[side] = `${gap[side]} ${d.word}`.trim();
  }
  return gaps;
}

function ResultCard({
  item,
  questionId,
  soundAlikes,
  regrades,
  label,
}: {
  item: ProviderResult;
  questionId: number;
  soundAlikes: boolean;
  regrades: number;
  label: string;
}) {
  if (item.error)
    return (
      <div className={panel}>
        <span className="font-semibold">{label}</span>
        <p className="mt-2 break-words text-sm text-diff-bad">
          {item.status === 429 ? 'Rate limit reached. ' : ''}
          {item.error}
        </p>
      </div>
    );

  const off = gradeAnswer({ id: questionId }, item.text, false);
  const on = gradeAnswer({ id: questionId }, item.text, true);
  const [grade, before] = soundAlikes ? [on, off] : [off, on];
  const left = new Set(mismatches(on).map((m) => `${m.heard}|${m.meant}`));
  const forgiven = mismatches(off).filter((m) => !left.has(`${m.heard}|${m.meant}`));

  return (
    <div className={panel}>
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-base font-bold ${BADGE[grade.level]}`}>{LEVEL_LABELS[grade.level]}</span>
        <span className="min-w-0">
          {label} <span className="text-muted">· {(item.ms / 1000).toFixed(1)}s</span>
        </span>
      </div>

      <div aria-live="polite">
        {regrades > 0 && (
          // A new key each time, so the flash plays again.
          <p key={regrades} data-regraded className="mt-2 animate-regraded rounded-lg px-2 py-1">
            <strong>Regraded, near misses {soundAlikes ? 'on' : 'off'}:</strong>{' '}
            {grade.level === before.level
              ? `still ${LEVEL_LABELS[grade.level]}`
              : `${LEVEL_LABELS[before.level]} → ${LEVEL_LABELS[grade.level]}`}
          </p>
        )}
      </div>

      <p className="mt-2 text-xs text-muted">
        Near misses off: <strong className={soundAlikes ? '' : 'text-ink'}>{LEVEL_LABELS[off.level]}</strong> · on:{' '}
        <strong className={soundAlikes ? 'text-ink' : ''}>{LEVEL_LABELS[on.level]}</strong>
      </p>
      {forgiven.length > 0 && (
        <ul className="mt-1 text-xs">
          {forgiven.map((m, i) => (
            <li key={i}>
              {soundAlikes ? 'Forgiven' : 'Would be forgiven'}: heard “{m.heard}” for “{m.meant}”
            </li>
          ))}
        </ul>
      )}

      <p className="mt-2 leading-relaxed" title="Red: heard but not in the answer. Struck through: in the answer but not heard.">
        {grade.diffs.map((d, i) => (
          <span key={i}>
            <span className={d.op === 0 ? '' : `rounded bg-diff-bad-bg text-diff-bad ${d.op === -1 ? 'line-through' : ''}`}>{d.word}</span>{' '}
          </span>
        ))}
      </p>
      {grade.missingIdeas.length > 0 && <p className="mt-1 text-xs text-muted">Missing ideas: {grade.missingIdeas.join('; ')}.</p>}
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-muted">Exact words heard</summary>
        <p className="mt-1 break-words">{item.text || '(nothing)'}</p>
      </details>
    </div>
  );
}

function Scoreboard({ runs, soundAlikes, providers, onClear }: { runs: Run[]; soundAlikes: boolean; providers: Provider[]; onClear: () => void }) {
  const rows = useMemo(() => {
    const table = new Map<string, { id: ProviderId; hints: HintMode; counts: Record<Level, number>; ms: number; ok: number; errors: number }>();
    for (const run of runs) {
      for (const item of run.items) {
        const hints = hintMode(run.hints);
        const key = `${item.id}|${hints}`;
        const row = table.get(key) ?? {
          id: item.id,
          hints,
          counts: { none: 0, bronze: 0, silver: 0, gold: 0 },
          ms: 0,
          ok: 0,
          errors: 0,
        };
        const level = item.text === undefined || item.error ? item.level : gradeAnswer({ id: run.questionId }, item.text, soundAlikes).level;
        if (item.error || !level) row.errors++;
        else {
          row.counts[level]++;
          row.ms += item.ms;
          row.ok++;
        }
        table.set(key, row);
      }
    }
    return [...table.values()]
      .map((r) => ({
        ...r,
        points: r.ok ? (r.counts.gold * 3 + r.counts.silver * 2 + r.counts.bronze) / r.ok : -1,
      }))
      .sort((a, b) => b.points - a.points);
  }, [runs, soundAlikes]);

  if (rows.length === 0) return null;
  return (
    <section className={`${panel} shrink-0`}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">
          Scoreboard <span className="font-normal text-muted">
            {runs.length} recording{runs.length === 1 ? '' : 's'}, near misses {soundAlikes ? 'on' : 'off'}
          </span>
        </h2>
        <button onClick={onClear} className="text-xs underline">
          Clear
        </button>
      </div>
      <div className="mt-1 overflow-auto lg:max-h-36">
        <table className="w-full text-left text-xs">
          <thead className="text-muted">
            <tr>
              {['Service', 'Told', 'Gold', 'Silver', 'Bronze', 'None', 'Failed', 'Score', 'Time'].map((h) => (
                <th key={h} className="sticky top-0 bg-card px-1.5 py-1" title={h === 'Score' ? 'Average of Gold 3, Silver 2, Bronze 1, none 0. Failed recordings are left out.' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.id}|${r.hints}`} className="border-t border-line [&>td]:px-1.5 [&>td]:py-1">
                <td>{providers.find((p) => p.id === r.id)?.label ?? r.id}</td>
                <td className="whitespace-nowrap">{{ words: 'Old words', answer: 'Answer', none: 'Nothing' }[r.hints]}</td>
                <td>{r.counts.gold}</td>
                <td>{r.counts.silver}</td>
                <td>{r.counts.bronze}</td>
                <td>{r.counts.none}</td>
                <td>{r.errors}</td>
                <td className="font-bold">{r.points < 0 ? '–' : r.points.toFixed(2)}</td>
                <td>{r.ok ? `${(r.ms / r.ok / 1000).toFixed(1)}s` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
