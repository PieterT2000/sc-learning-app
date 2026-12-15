'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { gradeAnswer, type Grade } from '@/lib/scoring';
import { resultUtterances } from '@/lib/resultSpeech';
import { FEEDBACK_LEVELS, type FeedbackLevel } from '@/lib/feedbackLevels';
import { getSupportedMimeType, extensionForMimeType } from '@/lib/audioFormat';
import { transcribeAudio } from '@/lib/transcribeAudio';
import { speak, primeVoices, abortSpeech } from '@/lib/tts';
import { startVoiceActivityMonitor, type VoiceActivityHandle } from '@/lib/voiceActivity';
import {
  HANDS_FREE_CONFIG as CFG,
  LISTEN_WAITS,
  listenTimings,
  type ListenWait,
} from '@/lib/handsFreeConfig';
import { useWakeLock } from '@/lib/useWakeLock';
import { stripTriggerPhrase, type VoiceCommand } from '@/lib/triggerPhrase';
import { startTriggerListener, type TriggerListener } from '@/lib/triggerListener';
import { loadSettings, recordSessionComplete, type CatechismQuestion } from '@/lib/progressStore';
import { useSessionLog, type SessionAnswer } from '@/lib/useSessionLog';
import { DiffResult } from './DiffResult';
import { QuestionBar } from './QuestionBar';

// How many questions to spell out on the start-screen overview before
// collapsing the rest into a "+ N more" line.
const OVERVIEW_PREVIEW = 8;

type Phase =
  | 'off'
  | 'asking'
  | 'listening'
  | 'stalled'
  | 'capturing'
  | 'transcribing'
  | 'no-answer'
  | 'typing' // fallback: no mic, or transcription failed - type the answer instead
  | 'result'
  | 'complete';

export function HandsFreeMode({
  feedbackLevel,
  listenWait,
  questions,
  onExit,
}: {
  feedbackLevel: FeedbackLevel;
  listenWait: ListenWait;
  questions: CatechismQuestion[];
  onExit: (answers: SessionAnswer[], completed: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('off');
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [result, setResult] = useState<Grade | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [typedAnswer, setTypedAnswer] = useState('');
  // Persistent (session-long) fallback notice, separate from the transient `error`.
  const [degraded, setDegraded] = useState<'' | 'no-mic' | 'stt-down'>('');

  // Refs, not state, drive the control flow below. This whole loop runs
  // across several `await`s (speak -> listen -> transcribe -> speak again),
  // and React state read inside those closures would go stale between
  // renders. Refs always read the current value regardless of when the
  // closure fires.
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef('');
  const vadRef = useRef<VoiceActivityHandle | null>(null);

  const { acquire: acquireWakeLock, release: releaseWakeLock } = useWakeLock();

  const { record, addFeedback, answers, progress } = useSessionLog();

  // Whether voice commands ("done", "skip", ...) are on (switched in Settings).
  const [sayDone] = useState(() => loadSettings().sayDone);
  const listenerRef = useRef<TriggerListener | null>(null);
  const commandRef = useRef<(command: VoiceCommand) => void>(() => {});
  const saidDoneRef = useRef(false); // the answer was finished by saying "done" on its own

  const activeRef = useRef(false); // false once the session has been torn down
  const completedRef = useRef(false); // every question in the set has been answered
  const micAvailableRef = useRef(true); // false when getUserMedia was denied - session runs in type mode
  const sttDownRef = useRef(false); // true once /api/transcribe has failed - skip recording, go straight to typing
  const noAnswerCountRef = useRef(0); // consecutive misses on the current question
  const currentIndexRef = useRef(0);
  const hasSpokenRef = useRef(false);
  const listenStartRef = useRef(0);
  const silenceStartRef = useRef<number | null>(null);
  const captureFinishedRef = useRef(false); // guards against double-firing finishCapture
  const skipRequestedRef = useRef(false); // set while reading a result aloud, when the user taps "Next question"

  const question = questions[index];
  const isListening = phase === 'listening' || phase === 'capturing' || phase === 'stalled';
  const selectedFeedback =
    FEEDBACK_LEVELS.find((f) => f.id === feedbackLevel) ?? FEEDBACK_LEVELS[1];

  const stopListener = useCallback(() => {
    listenerRef.current?.stop();
    listenerRef.current = null;
  }, []);

  const teardownAudio = useCallback(() => {
    stopListener();
    vadRef.current?.stop();
    vadRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current = null;
  }, [stopListener]);

  // Cuts short whatever result is being read aloud (the "Next question" button)
  // and lets the loop advance.
  const requestSkip = useCallback(() => {
    if (skipRequestedRef.current) return;
    skipRequestedRef.current = true;
    abortSpeech();
  }, []);

  // A pause that also ends early if the user asks to skip (or the session ends).
  const sleepUnlessSkipped = useCallback((ms: number) => {
    return new Promise<void>((resolve) => {
      const start = performance.now();
      const tick = () => {
        if (!activeRef.current || skipRequestedRef.current || performance.now() - start >= ms) {
          resolve();
          return;
        }
        setTimeout(tick, 100);
      };
      tick();
    });
  }, []);

  const endSession = useCallback(() => {
    activeRef.current = false;
    abortSpeech();
    releaseWakeLock();
    teardownAudio();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setPhase('off');
    setMicLevel(0);
    onExit(answers(), completedRef.current);
  }, [teardownAudio, releaseWakeLock, onExit, answers]);

  // Safety net if the user navigates away or switches modes mid-session.
  useEffect(() => {
    return () => {
      activeRef.current = false;
      abortSpeech();
      vadRef.current?.stop();
      listenerRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const finishCapture = useCallback((outcome: 'answered' | 'no-answer') => {
    if (captureFinishedRef.current) return;
    captureFinishedRef.current = true;

    vadRef.current?.stop();
    vadRef.current = null;
    stopListener();

    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    recorder.onstop = () => {
      if (!activeRef.current) return;
      if (outcome === 'no-answer') void handleNoAnswer();
      else void handleAnswer();
    };
    recorder.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCapture = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;

    const mimeType = getSupportedMimeType();
    mimeTypeRef.current = mimeType;
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: CFG.audioBitsPerSecond,
    });
    chunksRef.current = [];
    captureFinishedRef.current = false;
    saidDoneRef.current = false;
    hasSpokenRef.current = false;
    silenceStartRef.current = null;
    listenStartRef.current = performance.now();
    const { trailingSilenceMs, noSpeechMs, maxRecordingMs } = listenTimings(listenWait);

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorderRef.current = recorder;
    recorder.start();
    setPhase('listening');

    if (sayDone) {
      listenerRef.current = startTriggerListener(stream, mimeType, (command) =>
        commandRef.current(command)
      );
    }

    vadRef.current = startVoiceActivityMonitor(stream, (rms) => {
      if (!activeRef.current || captureFinishedRef.current) return;
      setMicLevel(rms);

      const now = performance.now();
      const speaking = rms > CFG.speechRmsThreshold;
      listenerRef.current?.sample(speaking, now);

      if (speaking) {
        if (!hasSpokenRef.current) {
          hasSpokenRef.current = true;
          setPhase('capturing');
        }
        silenceStartRef.current = null;
      } else if (hasSpokenRef.current) {
        // They've spoken at least once - watch for them trailing off.
        if (silenceStartRef.current === null) silenceStartRef.current = now;
        else if (trailingSilenceMs !== null && now - silenceStartRef.current > trailingSilenceMs) {
          finishCapture('answered');
          return;
        }
      } else {
        // Nobody's said anything yet.
        if (now - listenStartRef.current > CFG.stallMs) setPhase('stalled');
        if (noSpeechMs !== null && now - listenStartRef.current > noSpeechMs) {
          finishCapture('no-answer');
          return;
        }
      }

      if (now - listenStartRef.current > maxRecordingMs) {
        finishCapture(hasSpokenRef.current ? 'answered' : 'no-answer');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishCapture, listenWait]);

  const goToQuestion = useCallback(
    async (qIndex: number) => {
      currentIndexRef.current = qIndex;
      setIndex(qIndex);
      setError(null);
      setTranscript('');
      setResult(null);
      setTypedAnswer('');
      skipRequestedRef.current = false;
      noAnswerCountRef.current = 0;
      setPhase('asking');

      await speak(questions[qIndex].question);
      if (!activeRef.current) return;
      if (micAvailableRef.current && streamRef.current && !sttDownRef.current) startCapture();
      else setPhase('typing'); // no mic (or STT is down) - type the answer
    },
    [startCapture, questions]
  );

  const handleNoAnswer = useCallback(async () => {
    noAnswerCountRef.current += 1;
    // After a second miss on the same question, stop re-asking into the void -
    // offer to type it instead.
    if (noAnswerCountRef.current >= 2) {
      setError(null);
      setTypedAnswer('');
      setPhase('typing');
      await speak('Still not catching that. You can type the answer instead.');
      return;
    }
    setPhase('no-answer');
    await speak("I didn't catch that. Let's try again.");
    if (!activeRef.current) return;
    await goToQuestion(currentIndexRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goToQuestion]);

  // Everything downstream of "we have a scored answer" - shared by the spoken
  // path (handleAnswer) and the typed fallback (submitTypedAnswer).
  const presentResult = useCallback(
    async (scored: Grade, answerText: string) => {
      const q = questions[currentIndexRef.current];
      setTranscript(answerText);
      setResult(scored);
      setPhase('result');

      record(q, scored, answerText);

      // Read the result aloud (hands-free is meant to work with the screen
      // off), following the chosen feedback level. Any of it can be cut short
      // by the user tapping "Next question".
      skipRequestedRef.current = false;

      const utterances = await resultUtterances(
        scored,
        q.answer,
        answerText,
        feedbackLevel,
        (feedback) => {
          addFeedback(q.id, feedback);
          setResult((cur) => (cur ? { ...cur, feedback } : cur));
        }
      );
      if (!activeRef.current) return;

      for (const u of utterances) {
        if (!activeRef.current || skipRequestedRef.current) break;
        await speak(u.text, u.rate ? { rate: u.rate } : undefined);
      }
      if (activeRef.current && !skipRequestedRef.current) {
        await sleepUnlessSkipped(CFG.resultPauseMs);
      }

      const wasSkipped = skipRequestedRef.current;
      skipRequestedRef.current = false;
      if (!activeRef.current) return;

      if (currentIndexRef.current < questions.length - 1) {
        await goToQuestion(currentIndexRef.current + 1);
      } else {
        setPhase('complete');
        recordSessionComplete();
        completedRef.current = true;
        if (!wasSkipped) await speak("That's this session's questions done. Nicely done.");
        if (activeRef.current) endSession(); // Exit may already have done it
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [goToQuestion, endSession, questions, feedbackLevel, sleepUnlessSkipped]
  );

  const handleAnswer = useCallback(async () => {
    const q = questions[currentIndexRef.current];
    setPhase('transcribing');
    try {
      const mimeType = mimeTypeRef.current || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const ext = extensionForMimeType(mimeType);

      const heard = await transcribeAudio(blob, `answer.${ext}`, q.id);
      if (!activeRef.current) return;
      const { text, found: saidDone } = stripTriggerPhrase(heard, { bare: saidDoneRef.current });

      // Groq reached but returned nothing usable - treat as a miss. Just "I'm
      // done" is different: they don't know it, so grade it and move on.
      if (!text.trim() && !saidDone) {
        await handleNoAnswer();
        return;
      }

      noAnswerCountRef.current = 0;
      await presentResult(gradeAnswer(q, text), text);
    } catch (err) {
      console.error(err);
      if (!activeRef.current) return;
      // Transcription service unreachable (rate limit / outage). Stop recording
      // for the rest of the session and let them type - the diff and scoring
      // are identical either way.
      sttDownRef.current = true;
      setDegraded((d) => d || 'stt-down');
      setTypedAnswer('');
      setPhase('typing');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentResult, handleNoAnswer, questions]);

  const startSession = useCallback(async () => {
    setError(null);
    activeRef.current = true;
    primeVoices(); // must run in this user-gesture handler for iOS audio unlock

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      micAvailableRef.current = true;
      void acquireWakeLock(); // keep the screen on for the whole session
    } catch (err) {
      console.error(err);
      // No mic (denied, or an insecure context on a phone). The session still
      // runs - questions are read aloud and answers are typed.
      micAvailableRef.current = false;
      setDegraded('no-mic');
    }

    await goToQuestion(0);
  }, [goToQuestion, acquireWakeLock]);

  const iAmDone = useCallback(() => {
    if (phase === 'listening' || phase === 'stalled' || phase === 'capturing') {
      finishCapture('answered');
    }
  }, [phase, finishCapture]);

  // Throws the current answer away and asks the question again.
  const repeatQuestion = useCallback(() => {
    abortSpeech();
    teardownAudio();
    void goToQuestion(currentIndexRef.current);
  }, [goToQuestion, teardownAudio]);

  // Moves on without grading this question.
  const skipQuestion = useCallback(() => {
    if (captureFinishedRef.current) return; // already being checked
    abortSpeech();
    teardownAudio();
    if (currentIndexRef.current < questions.length - 1) {
      void goToQuestion(currentIndexRef.current + 1);
    } else {
      endSession();
    }
  }, [goToQuestion, teardownAudio, endSession, questions]);

  commandRef.current = (command) => {
    if (!activeRef.current) return;
    if (command === 'done') {
      saidDoneRef.current = true;
      finishCapture('answered');
    } else if (command === 'skip') skipQuestion();
    else if (command === 'restart') repeatQuestion();
    else endSession();
  };

  const submitTypedAnswer = useCallback(async () => {
    const typed = typedAnswer.trim();
    if (!typed) return;
    const q = questions[currentIndexRef.current];
    setError(null);
    noAnswerCountRef.current = 0;
    await presentResult(gradeAnswer(q, typed), typed);
  }, [typedAnswer, questions, presentResult]);

  const retryRecording = useCallback(() => {
    if (!streamRef.current) return;
    setError(null);
    startCapture();
  }, [startCapture]);

  const finishHow = sayDone ? 'say “done”' : 'tap “Done”';

  const statusText: Record<Phase, string> = {
    off: '',
    asking: 'Reading the question…',
    listening: 'Waiting for you to start…',
    stalled: 'Take your time…',
    capturing: 'Listening — go ahead…',
    transcribing: 'Checking your answer…',
    'no-answer': "Didn't catch that…",
    typing: '',
    result: '',
    complete: 'Session complete 🎉',
  };

  const cls = {
    statusBar: 'flex justify-between pb-4 pt-3 text-xs text-muted',
    sectionLabel: 'mb-2 text-[13px] tracking-[1px] text-muted',
    status: 'mb-3 text-[15px] text-[#555]',
    primaryButton:
      'mt-4 w-full cursor-pointer rounded-2xl border-0 bg-accent py-4 text-base font-semibold text-white',
    doneButton:
      'cursor-pointer rounded-xl border border-accent bg-accent px-3 py-3.5 text-sm font-semibold text-white',
    secondaryButton:
      'flex-1 cursor-pointer rounded-xl border border-line bg-transparent px-3 py-3.5 text-sm font-semibold text-accent',
    exitButton:
      'flex-1 cursor-pointer rounded-xl border border-diff-bad bg-transparent px-3 py-3.5 text-sm font-semibold text-diff-bad',
    backLink: 'mt-3 w-full cursor-pointer border-0 bg-transparent py-3 text-sm text-muted',
    overviewKey:
      'shrink-0 grow-0 basis-[76px] pt-0.5 text-[11px] font-semibold tracking-[1px] text-accent',
    overviewVal: 'flex-1 text-sm leading-normal text-ink',
    qItem: 'flex gap-2.5 py-2.5 text-[15px] leading-[1.45] text-ink',
    qId: 'shrink-0 grow-0 basis-8 pt-[3px] text-xs font-bold tracking-[0.5px] text-accent',
  };

  if (!question && phase === 'off') {
    return (
      <div>
        <p className={cls.status}>No questions available for this session.</p>
        <button onClick={() => onExit([], false)} className={cls.backLink}>
          ← Back to Home
        </button>
      </div>
    );
  }

  return (
    <div>
      {degraded === 'no-mic' && (
        <div className="mb-4 rounded-xl border border-line bg-card px-4 py-3 text-sm leading-relaxed text-muted">
          No microphone access — type each answer instead. Questions are still read aloud.
        </div>
      )}
      {degraded === 'stt-down' && (
        <div className="mb-4 rounded-xl border border-line bg-card px-4 py-3 text-sm leading-relaxed text-muted">
          Can’t reach the transcription service — type your answers for now.
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-diff-bad bg-diff-bad-bg px-4 py-3 text-sm leading-relaxed text-diff-bad">
          {error}
        </div>
      )}

      {phase === 'off' && (
        <div>
          <div className={cls.statusBar}>
            <span>This session</span>
            <span>
              {questions.length} question{questions.length === 1 ? '' : 's'} · ~
              {Math.max(1, Math.round(questions.length * 0.6))} min
            </span>
          </div>

          <div className="mb-5 mt-1 rounded-xl bg-card p-4">
            <div className="mb-2.5 flex gap-3">
              <span className={cls.overviewKey}>WAIT</span>
              <span className={cls.overviewVal}>
                {listenWait === 'forever'
                  ? `Forever — ${finishHow} when you’ve finished.`
                  : `${LISTEN_WAITS.find((w) => w.id === listenWait)?.label} of quiet, then it checks your answer.`}
                {sayDone && listenWait !== 'forever' && ' Say “done” to finish sooner.'}
              </span>
            </div>
            {sayDone && (
              <div className="mb-2.5 flex gap-3">
                <span className={cls.overviewKey}>VOICE</span>
                <span className={cls.overviewVal}>
                  Say “done” to check your answer, “skip” for the next question, “restart” to
                  start the answer again, or “end session”. Pause after each one.
                </span>
              </div>
            )}
            <div className="mb-2.5 flex gap-3">
              <span className={cls.overviewKey}>GRADING</span>
              <span className={cls.overviewVal}>
                Each answer earns Bronze, Silver or Gold, by how close you get.
              </span>
            </div>
            <div className="flex gap-3">
              <span className={cls.overviewKey}>FEEDBACK</span>
              <span className={cls.overviewVal}>
                {selectedFeedback.label} — {selectedFeedback.blurb.toLowerCase()}
                {'. Tap "Next question" to skip it.'}
              </span>
            </div>
          </div>

          <div className={cls.sectionLabel}>QUESTIONS</div>
          <ol className="mt-1 list-none p-0">
            {questions.slice(0, OVERVIEW_PREVIEW).map((q, i, shown) => {
              const noBorder = i === shown.length - 1 && questions.length <= OVERVIEW_PREVIEW;
              return (
                <li
                  key={q.id}
                  className={`${cls.qItem} ${noBorder ? 'border-b-0' : 'border-b border-b-[#ececec]'}`}
                >
                  <span className={cls.qId}>Q{q.id}</span>
                  <span>{q.question}</span>
                </li>
              );
            })}
            {questions.length > OVERVIEW_PREVIEW && (
              <li className={`${cls.qItem} border-b-0 !text-muted`}>
                <span className={cls.qId} />
                <span>+ {questions.length - OVERVIEW_PREVIEW} more</span>
              </li>
            )}
          </ol>

          <p className="mb-5 mt-[18px] text-xs leading-normal text-muted">
            {listenWait === 'forever'
              ? `Each question is read aloud and waits for you. To check your answer, ${finishHow}.`
              : 'Hands-free from here: each question is read aloud, you answer, and it moves on by itself once you stop talking.'}
            {' '}Change the wait in Settings.
          </p>

          <button onClick={startSession} className={cls.primaryButton}>
            Start Listening
          </button>
          <button onClick={() => onExit([], false)} className={cls.backLink}>
            ← Back to Home
          </button>
        </div>
      )}

      {phase !== 'off' && (
        <div>
          <div className={cls.statusBar}>
            <span>
              Question {index + 1} of {questions.length}
            </span>
            <span>Hands-free</span>
          </div>
          <div className="mb-4">
            <QuestionBar
              ids={questions.map((q) => q.id)}
              progress={progress}
              currentId={question.id}
            />
          </div>
          <div className={cls.sectionLabel}>QUESTION {question.id}</div>
          <h1 className="mb-6 text-xl font-semibold leading-normal text-ink">{question.question}</h1>

          {isListening && (
            <div className="my-10 text-center">
              <div className="mx-auto flex h-[120px] w-[120px] animate-micpulse items-center justify-center rounded-full border-[3px] border-accent">
                <div
                  className="text-[40px] transition-transform duration-100 ease-out"
                  style={{ transform: `scale(${1 + Math.min(micLevel * 3, 0.6)})` }}
                >
                  🎙️
                </div>
              </div>
              <div className="mt-4 text-sm font-medium text-accent">
                {statusText[phase] || 'Listening…'}
              </div>
            </div>
          )}

          {!isListening && statusText[phase] && (
            <p className={cls.status}>{statusText[phase]}</p>
          )}

          {isListening && (
            <div className="mt-6 text-center">
              <span className="block text-xs text-muted">
                {listenWait === 'forever'
                  ? `Take as long as you like, then ${finishHow}`
                  : `${sayDone ? 'Say or tap' : 'Tap'} “Done”, or stay quiet for ${listenWait} seconds`}
              </span>
              {sayDone && (
                <span className="mt-1 block text-xs text-muted">
                  Also: “skip”, “restart”, “end session”
                </span>
              )}
            </div>
          )}

          {phase === 'typing' && (
            <div className="mt-2">
              <textarea
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                rows={4}
                autoFocus
                placeholder="Type your answer…"
                className="w-full resize-y rounded-xl border border-line bg-white p-3 text-[15px] leading-relaxed text-ink outline-none focus:border-accent"
              />
              <button
                onClick={submitTypedAnswer}
                disabled={!typedAnswer.trim()}
                className={`${cls.primaryButton} disabled:cursor-default disabled:opacity-40`}
              >
                Check answer
              </button>
              {micAvailableRef.current && streamRef.current && degraded === '' && (
                <button
                  onClick={retryRecording}
                  className="mt-2 w-full cursor-pointer rounded-xl border border-line bg-transparent py-3.5 text-sm font-semibold text-accent"
                >
                  Try recording again
                </button>
              )}
            </div>
          )}

          {phase === 'result' && result && <DiffResult transcript={transcript} result={result} />}

          {phase === 'result' && (
            <button onClick={requestSkip} className={cls.primaryButton}>
              Next question &rarr;
            </button>
          )}

          {isListening ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button onClick={iAmDone} className={cls.doneButton}>
                Done — check it
              </button>
              <button onClick={skipQuestion} className={cls.secondaryButton}>
                Skip
              </button>
              <button onClick={repeatQuestion} className={cls.secondaryButton}>
                Restart
              </button>
              <button onClick={endSession} className={cls.exitButton}>
                End session
              </button>
            </div>
          ) : (
            <div className="mt-4 flex gap-2.5">
              {phase !== 'complete' && (
                <button onClick={repeatQuestion} className={cls.secondaryButton}>
                  Repeat Question
                </button>
              )}
              <button onClick={endSession} className={cls.exitButton}>
                End session
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
