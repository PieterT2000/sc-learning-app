'use client';

/**
 * "Speak & edit": the not-hands-free way to answer. Tap to speak, tap to stop,
 * fix anything the transcription got wrong, then check it. Nothing is scored
 * until "Check answer", and nothing advances until you say so.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { scoreAnswer, type ScoreResult } from '@/lib/scoring';
import { resultUtterances } from '@/lib/resultSpeech';
import type { FeedbackLevel } from '@/lib/feedbackLevels';
import { getSupportedMimeType, extensionForMimeType } from '@/lib/audioFormat';
import { transcribeAudio } from '@/lib/transcribeAudio';
import { speak, abortSpeech } from '@/lib/tts';
import { startVoiceActivityMonitor, type VoiceActivityHandle } from '@/lib/voiceActivity';
import { HANDS_FREE_CONFIG as CFG } from '@/lib/handsFreeConfig';
import { useWakeLock } from '@/lib/useWakeLock';
import { recordSessionComplete, type CatechismQuestion } from '@/lib/progressStore';
import { useSessionLog, type SessionAnswer } from '@/lib/useSessionLog';
import { DiffResult } from './DiffResult';
import type { StudyMode } from './HomeScreen';

const MODE_LABELS: Record<StudyMode, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

type Phase = 'compose' | 'recording' | 'transcribing' | 'result';

const primaryButton =
  'mt-4 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white disabled:cursor-default disabled:opacity-40';
const secondaryButton =
  'flex-1 cursor-pointer rounded-xl border border-line bg-transparent px-3 py-3.5 text-sm font-semibold text-accent';
const linkButton = 'mt-2 w-full cursor-pointer border-0 bg-transparent py-3 text-sm text-muted';

export function ReviewMode({
  mode,
  feedbackLevel,
  questions,
  onExit,
}: {
  mode: StudyMode;
  feedbackLevel: FeedbackLevel;
  questions: CatechismQuestion[];
  onExit: (answers: SessionAnswer[], completed: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('compose');
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false); // show the text box even while it's empty
  const [submitted, setSubmitted] = useState('');
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  // Counters that make stale async work harmless: `turn` changes with the
  // question (or on exit), `speech` whenever we want the app to stop talking.
  const turnRef = useRef(0);
  const speechRef = useRef(0);
  const startingRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const vadRef = useRef<VoiceActivityHandle | null>(null);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const { acquire: acquireWakeLock } = useWakeLock();
  const { record, addFeedback, answers } = useSessionLog(mode);
  const question = questions[index];
  const isLast = index >= questions.length - 1;

  const hush = useCallback(() => {
    speechRef.current++;
    abortSpeech();
  }, []);

  const releaseMic = useCallback(() => {
    clearTimeout(maxTimerRef.current);
    vadRef.current?.stop();
    vadRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setMicLevel(0);
  }, []);

  useEffect(() => {
    void acquireWakeLock();
  }, [acquireWakeLock]);

  // New question: clear the slate and read it out. Cleanup (next question or
  // exit) silences the app and throws away any recording still running.
  useEffect(() => {
    setPhase('compose');
    setDraft('');
    setTyping(false);
    setResult(null);
    setError(null);
    if (question) void speak(question.question);

    return () => {
      turnRef.current++;
      hush();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
      recorderRef.current = null;
      releaseMic();
    };
  }, [question, hush, releaseMic]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  const startRecording = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    const turn = turnRef.current;
    hush(); // never record the app's own voice
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (turn !== turnRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: CFG.audioBitsPerSecond,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        releaseMic();
        void transcribe(new Blob(chunks, { type: mimeType || 'audio/webm' }), turn);
      };
      recorderRef.current = recorder;
      recorder.start();
      setPhase('recording');

      // The level meter only shows that the mic is hearing you - stopping is up to you.
      vadRef.current = startVoiceActivityMonitor(stream, setMicLevel);
      maxTimerRef.current = setTimeout(stopRecording, CFG.maxRecordingForeverMs);
    } catch (err) {
      console.error(err);
      releaseMic();
      if (turn !== turnRef.current) return;
      setError('Couldn’t use the microphone — you can type your answer instead.');
      setTyping(true);
    } finally {
      startingRef.current = false;
    }
  };

  const transcribe = async (blob: Blob, turn: number) => {
    setPhase('transcribing');
    try {
      const text = (await transcribeAudio(blob, `answer.${extensionForMimeType(blob.type)}`)).trim();
      if (turn !== turnRef.current) return;
      if (text) setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text));
      else setError('Didn’t catch anything — try again, or type it.');
    } catch (err) {
      console.error(err);
      if (turn !== turnRef.current) return;
      setError('Couldn’t reach the transcription service — try again, or type your answer.');
      setTyping(true);
    }
    setPhase('compose');
  };

  const checkAnswer = async () => {
    const answer = draft.trim();
    if (!answer) return;
    hush();
    const turn = turnRef.current;
    const speech = speechRef.current;
    const stale = () => turn !== turnRef.current || speech !== speechRef.current;

    const scored = scoreAnswer(mode, question.answer, answer);
    setSubmitted(answer);
    setResult(scored);
    setError(null);
    setPhase('result');
    record(question, scored, answer);

    const utterances = await resultUtterances(
      scored,
      question.answer,
      answer,
      feedbackLevel,
      (feedback) => {
        addFeedback(question.id, feedback);
        if (turn !== turnRef.current) return;
        setResult((cur) => (cur && cur.mode !== 'hard' ? { ...cur, feedback } : cur));
      }
    );
    for (const u of utterances) {
      if (stale()) return;
      await speak(u.text, u.rate ? { rate: u.rate } : undefined);
    }
  };

  const next = () => {
    if (!isLast) {
      setIndex((i) => i + 1);
      return;
    }
    recordSessionComplete();
    onExit(answers(), true);
  };

  const exit = () => onExit(answers(), false);

  const repeatQuestion = () => {
    hush();
    void speak(question.question);
  };

  if (!question) {
    return (
      <div>
        <p className="mb-3 text-[15px] text-[#555]">No questions available for this session.</p>
        <button onClick={exit} className={linkButton}>
          ← Back to Home
        </button>
      </div>
    );
  }

  const showText = typing || draft !== '';

  return (
    <div>
      <div className="flex justify-between pb-4 pt-3 text-xs text-muted">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <span>{MODE_LABELS[mode]} Mode · Speak &amp; edit</span>
      </div>
      <div className="mb-2 text-[13px] tracking-[1px] text-muted">QUESTION {question.id}</div>
      <h1 className="mb-6 text-xl font-semibold leading-normal text-ink">{question.question}</h1>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-diff-bad bg-diff-bad-bg px-4 py-3 text-sm leading-relaxed text-diff-bad"
        >
          {error}
        </div>
      )}

      {phase === 'compose' && !showText && (
        <>
          <button onClick={startRecording} className={primaryButton}>
            🎙️ Start speaking
          </button>
          <button onClick={() => setTyping(true)} className={linkButton}>
            or type your answer
          </button>
        </>
      )}

      {phase === 'compose' && showText && (
        <>
          <textarea
            value={draft}
            onChange={(e) => {
              setTyping(true); // keep the box open if they clear it
              setDraft(e.target.value);
            }}
            rows={6}
            aria-label="Your answer"
            placeholder="Type your answer…"
            className="w-full resize-y rounded-xl border border-line bg-white p-3 text-[15px] leading-relaxed text-ink outline-none focus:border-accent"
          />
          {draft.trim() && (
            <p className="mt-1 text-xs text-muted">Fix anything that was misheard, then check it.</p>
          )}
          <button onClick={checkAnswer} disabled={!draft.trim()} className={primaryButton}>
            Check answer
          </button>
          <div className="mt-2.5 flex gap-2.5">
            <button onClick={startRecording} className={secondaryButton}>
              🎙️ {draft.trim() ? 'Add more' : 'Speak'}
            </button>
            <button
              onClick={() => {
                setDraft('');
                setTyping(false);
                setError(null);
              }}
              className={secondaryButton}
            >
              Start over
            </button>
          </div>
        </>
      )}

      {phase === 'recording' && (
        <div className="my-8 text-center">
          <div className="mx-auto flex h-[120px] w-[120px] animate-micpulse items-center justify-center rounded-full border-[3px] border-accent">
            <div
              className="text-[40px] transition-transform duration-100 ease-out"
              style={{ transform: `scale(${1 + Math.min(micLevel * 3, 0.6)})` }}
            >
              🎙️
            </div>
          </div>
          <div className="mt-4 text-sm font-medium text-accent">
            Listening — pause as long as you like
          </div>
          <button onClick={stopRecording} className={primaryButton}>
            Stop
          </button>
        </div>
      )}

      {phase === 'transcribing' && <p className="text-[15px] text-[#555]">Writing out your answer…</p>}

      {phase === 'result' && result && (
        <>
          <DiffResult transcript={submitted} result={result} />
          <button onClick={next} className={primaryButton}>
            {isLast ? 'Finish session' : 'Next question →'}
          </button>
        </>
      )}

      <div className="mt-4 flex gap-2.5">
        {phase === 'compose' && (
          <button onClick={repeatQuestion} className={secondaryButton}>
            Repeat Question
          </button>
        )}
        <button
          onClick={exit}
          className="flex-1 cursor-pointer rounded-xl border border-diff-bad bg-transparent px-3 py-3.5 text-sm font-semibold text-diff-bad"
        >
          Exit
        </button>
      </div>
    </div>
  );
}
