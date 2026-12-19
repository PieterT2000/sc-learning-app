'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import seed from '@/lib/seed.json';
import { extensionForMimeType, getSupportedMimeType } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG } from '@/lib/handsFreeConfig';
import { LEVEL_LABELS, gradeAnswer, hardWordsFor, type Grade, type Level } from '@/lib/scoring';
import type { ProviderId, ProviderInfo, ProviderResult } from '@/lib/stt/providers';

/**
 * Speech-to-text lab: record (or upload) one answer, send it to several services at once
 * and see what each heard and how the app would grade it. Not linked from the app;
 * open /dev/stt. The scoreboard adds up every run so the best service shows itself.
 */

type Provider = ProviderInfo & { configured: boolean };
interface Item extends ProviderResult {
  grade: Grade | null;
}
interface Run {
  at: number;
  questionId: number;
  hints: boolean;
  items: Array<{ id: ProviderId; level: Level | null; ms: number; error: boolean }>;
}

const QUESTIONS = seed as Array<{ id: number; question: string; answer: string }>;
const STORAGE_KEY = 'sttLabRuns';
const POINTS: Record<Level, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
const BADGE: Record<Level, string> = {
  none: 'bg-level-none text-white',
  bronze: 'bg-level-bronze text-white',
  silver: 'bg-level-silver text-ink',
  gold: 'bg-level-gold text-ink',
};
// Questions that have given speech-to-text trouble: whereinto, fall, estate, baptized, communicateth, six, providence.
const TROUBLE: Array<[number, string]> = [
  [18, 'whereinto, fall, estate'],
  [13, 'estate'],
  [95, 'baptized'],
  [85, 'communicateth'],
  [9, 'six days'],
  [11, 'providence, preserving'],
  [92, 'a holy ordinance'],
  [4, 'holiness'],
];

export default function SttLab() {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [off, setOff] = useState(false);
  const [chosen, setChosen] = useState<Set<ProviderId>>(new Set());
  const [questionId, setQuestionId] = useState(18);
  const [hints, setHints] = useState(true);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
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
        setChosen(new Set(data.providers.filter((p) => p.configured).map((p) => p.id)));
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
        form.append('hints', hints ? '1' : '0');
        const res = await fetch('/api/dev/stt', { method: 'POST', body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `The lab answered ${res.status}.`);
        const graded: Item[] = (data.results as ProviderResult[]).map((r) => ({
          ...r,
          grade: r.error ? null : gradeAnswer({ id: questionId }, r.text),
        }));
        setItems(graded);
        const run: Run = {
          at: Date.now(),
          questionId,
          hints,
          items: graded.map((g) => ({
            id: g.id,
            level: g.grade?.level ?? null,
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

  function clearRuns() {
    localStorage.removeItem(STORAGE_KEY);
    setRuns([]);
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

  const ready = chosen.size > 0 && !recording && !busy;

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 pb-24">
      <header>
        <h1 className="text-xl font-bold">Speech-to-text lab</h1>
        <p className="mt-1 text-sm text-muted">
          Say an answer once. Every service you tick hears the same recording, and each result is graded the way the app grades it.
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="font-bold">1. Services</h2>
        {(['Groq', 'Azure', 'OpenAI'] as const).map((vendor) => (
          <div key={vendor} className="rounded-lg border border-line bg-card p-3">
            <div className="text-sm font-bold">{vendor}</div>
            {providers
              .filter((p) => p.vendor === vendor)
              .map((p) => (
                <label key={p.id} className={`mt-1 flex items-start gap-2 text-sm ${p.configured ? '' : 'opacity-50'}`}>
                  <input
                    type="checkbox"
                    className="mt-1"
                    disabled={!p.configured}
                    checked={chosen.has(p.id)}
                    onChange={() => toggle(p.id)}
                  />
                  <span>
                    {p.label}
                    <span className="block text-xs text-muted">
                      {p.configured ? p.price : `not set up (${vendor === 'OpenAI' ? 'OPENAI_API_KEY' : 'API key'} missing)`}
                    </span>
                  </span>
                </label>
              ))}
          </div>
        ))}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={hints} onChange={(e) => setHints(e.target.checked)} />
          <span>
            Send the old-word hints, as the app does
            <span className="block text-xs text-muted">
              Untick to hear what each service does on its own. The scoreboard keeps the two apart.
            </span>
          </span>
        </label>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">2. Question</h2>
        <div className="flex flex-wrap gap-2">
          {TROUBLE.map(([id, why]) => (
            <button
              key={id}
              onClick={() => setQuestionId(id)}
              className={`rounded-full border px-3 py-1 text-xs ${
                questionId === id ? 'border-accent bg-accent text-white' : 'border-line bg-card'
              }`}
            >
              Q{id}: {why}
            </button>
          ))}
        </div>
        <select
          className="w-full rounded-lg border border-line bg-card p-2 text-sm"
          value={questionId}
          onChange={(e) => setQuestionId(Number(e.target.value))}
        >
          {QUESTIONS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.id}. {q.question}
            </option>
          ))}
        </select>
        {question && (
          <div className="rounded-lg border border-line bg-card p-3 text-sm">
            <div className="font-bold">{question.question}</div>
            <p className="mt-1">{question.answer}</p>
            {hintWords.length > 0 && (
              <p className="mt-2 text-xs text-muted">Hint words for this answer: {hintWords.join(', ')}</p>
            )}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">3. Say it</h2>
        <div className="flex flex-wrap items-center gap-3">
          {recording ? (
            <button onClick={stopRecording} className="rounded-full bg-diff-bad px-5 py-3 font-bold text-white">
              Stop and send ({seconds}s)
            </button>
          ) : (
            <button
              onClick={startRecording}
              disabled={!ready}
              className="rounded-full bg-accent px-5 py-3 font-bold text-white disabled:opacity-40"
            >
              Record
            </button>
          )}
          <label className={`cursor-pointer text-sm underline ${ready ? '' : 'pointer-events-none opacity-40'}`}>
            or send an audio file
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
          {clip && !recording && (
            <button
              onClick={() => void send(clip.blob, clip.name)}
              disabled={!ready}
              className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-40"
            >
              Send the same recording again
            </button>
          )}
        </div>
        {clip && <audio controls src={clip.url} className="w-full" />}
        {busy && <p className="text-sm text-muted">Sending to {chosen.size} service(s)…</p>}
        {error && <p className="text-sm text-diff-bad">{error}</p>}
      </section>

      {items && (
        <section className="space-y-3">
          <h2 className="font-bold">Results for question {questionId}</h2>
          {items.map((item) => (
            <ResultCard key={item.id} item={item} provider={providers.find((p) => p.id === item.id)!} />
          ))}
        </section>
      )}

      <Scoreboard runs={runs} providers={providers} onClear={clearRuns} />
    </main>
  );
}

function ResultCard({ item, provider }: { item: Item; provider: Provider }) {
  const { grade } = item;
  return (
    <div className="rounded-lg border border-line bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{provider.label}</span>
        {grade && (
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${BADGE[grade.level]}`}>
            {LEVEL_LABELS[grade.level]}
          </span>
        )}
        <span className="text-xs text-muted">{(item.ms / 1000).toFixed(1)}s</span>
      </div>
      {item.error ? (
        <p className="mt-2 break-words text-sm text-diff-bad">
          {item.status === 429 ? 'Rate limit reached. ' : ''}
          {item.error}
        </p>
      ) : (
        grade && (
          <>
            <p className="mt-2 text-sm leading-relaxed">
              {grade.diffs.map((d, i) => (
                <span
                  key={i}
                  className={
                    d.op === 1
                      ? 'rounded bg-diff-bad-bg text-diff-bad'
                      : d.op === -1
                        ? 'rounded bg-diff-bad-bg text-diff-bad line-through'
                        : ''
                  }
                >
                  {d.word}{' '}
                </span>
              ))}
            </p>
            <p className="mt-1 text-xs text-muted">
              Red: said but not in the answer. Struck through: in the answer but not heard. Key ideas {grade.ideasCovered}/
              {grade.ideasTotal}
              {grade.missingIdeas.length > 0 && ` (missing: ${grade.missingIdeas.join('; ')})`}
            </p>
            <details className="mt-1 text-xs">
              <summary className="cursor-pointer text-muted">What it heard, exactly</summary>
              <p className="mt-1 break-words">{item.text || '(nothing)'}</p>
            </details>
          </>
        )
      )}
    </div>
  );
}

function Scoreboard({ runs, providers, onClear }: { runs: Run[]; providers: Provider[]; onClear: () => void }) {
  const rows = useMemo(() => {
    const table = new Map<string, { id: ProviderId; hints: boolean; counts: Record<Level, number>; ms: number; ok: number; errors: number }>();
    for (const run of runs) {
      for (const item of run.items) {
        const key = `${item.id}|${run.hints}`;
        const row = table.get(key) ?? {
          id: item.id,
          hints: run.hints,
          counts: { none: 0, bronze: 0, silver: 0, gold: 0 },
          ms: 0,
          ok: 0,
          errors: 0,
        };
        if (item.error || !item.level) row.errors++;
        else {
          row.counts[item.level]++;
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
  }, [runs]);

  if (rows.length === 0) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Scoreboard ({runs.length} recordings)</h2>
        <button onClick={onClear} className="text-xs underline">
          Clear
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <table className="w-full text-left text-xs">
          <thead className="text-muted">
            <tr>
              <th className="p-2">Service</th>
              <th className="p-2">Gold</th>
              <th className="p-2">Silver</th>
              <th className="p-2">Bronze</th>
              <th className="p-2">None</th>
              <th className="p-2">Failed</th>
              <th className="p-2" title="Gold 3, Silver 2, Bronze 1, none 0">
                Score
              </th>
              <th className="p-2">Avg time</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.id}|${r.hints}`} className="border-t border-line">
                <td className="p-2">
                  {providers.find((p) => p.id === r.id)?.label ?? r.id}
                  <span className="block text-muted">{r.hints ? 'with hints' : 'no hints'}</span>
                </td>
                <td className="p-2">{r.counts.gold}</td>
                <td className="p-2">{r.counts.silver}</td>
                <td className="p-2">{r.counts.bronze}</td>
                <td className="p-2">{r.counts.none}</td>
                <td className="p-2">{r.errors}</td>
                <td className="p-2 font-bold">{r.points < 0 ? '–' : r.points.toFixed(2)}</td>
                <td className="p-2">{r.ok ? `${(r.ms / r.ok / 1000).toFixed(1)}s` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">
        Score is the average of Gold 3, Silver 2, Bronze 1, none 0 over the recordings that came back. Failed
        recordings (rate limits and errors) are not in the score, so look at that column too.
      </p>
    </section>
  );
}
