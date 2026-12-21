'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gradeAnswer, LEVEL_BLURBS, LEVEL_LABELS, type Grade, type Level } from '@/lib/scoring';
import { resultUtterances } from '@/lib/resultSpeech';
import { getSupportedMimeType, extensionForMimeType, labelAudio, isAppleMobile } from '@/lib/audioFormat';
import { transcribeAudio, TranscribeError } from '@/lib/transcribeAudio';
import { speak, abortSpeech, setSpeechMuted, prefetchSpeech } from '@/lib/tts';
import { startVoiceActivityMonitor, type VoiceActivityHandle } from '@/lib/voiceActivity';
import { HANDS_FREE_CONFIG as CFG, listenTimings } from '@/lib/handsFreeConfig';
import { useWakeLock } from '@/lib/useWakeLock';
import { ArrowRight, Check, ChevronsRight, Ellipsis, MicOff, RotateCcw, X } from 'lucide-react';

import { stripTriggerPhrase, type VoiceCommand } from '@/lib/triggerPhrase';
import { startTriggerListener, type TriggerListener } from '@/lib/triggerListener';
import {
  loadSettings,
  recordSessionComplete,
  type CatechismQuestion,
  type Settings,
} from '@/lib/progressStore';
import { useSessionLog, type SessionAnswer } from '@/lib/useSessionLog';
import { logEvent } from '@/lib/sessionStore';
import { hasMouse } from '@/lib/hasMouse';
import { WordChips } from './WordChips';
import { Medal } from './Medal';
import { MARK_STYLE } from './markStyles';
import { AnswerEditor } from './AnswerEditor';
import { SettingsSheet } from './SettingsSheet';

/** A recording smaller than this holds no sound: even a second of speech is several times larger. */
const MIN_RECORDING_BYTES = 1000;

// For labels a screen reader reads: "Tap" on a touchscreen, "Click" with a mouse (as the Tap component shows).
const tapWord = () => (hasMouse() ? 'Click' : 'Tap');

// Lucide icons, drawn a little thinner than their default 2 to sit with Noto Serif.
const ICON = { strokeWidth: 2.25, 'aria-hidden': true } as const;

type Phase =
  | 'off'
  | 'asking'
  | 'listening'
  | 'stalled'
  | 'capturing'
  | 'transcribing'
  | 'no-answer'
  | 'editing' // "Edit text before submitting", or typing because there's no mic / transcription
  | 'result';

/** The circle's size and centre on the stage, and its ring width and inner gap. */
type Orb = { cx: number; cy: number; s: number; rw: number; gap: number };

/** Ways of leaving a question, each with its own animation. */
type Move = 'skip' | 'restart' | 'next';

const MOVE = 'duration-[600ms] ease-[cubic-bezier(.45,0,.2,1)] motion-reduce:transition-none';
const BARS = [0, 1, 2, 3, 4, 5, 6];

export function DockButton({
  label,
  onClick,
  children,
  primary,
  disabled,
  wide,
}: {
  label: React.ReactNode;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  primary?: boolean;
  disabled?: boolean;
  /** Room for a two-line label. */
  wide?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex ${wide ? 'w-[100px] leading-tight' : 'w-[70px]'} cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent text-[11px] disabled:cursor-default disabled:opacity-40 ${
        primary ? 'font-semibold text-accent' : 'text-muted'
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-full ${
          primary
            ? '-mt-2.5 h-[68px] w-[68px] bg-accent text-2xl text-white'
            : 'h-12 w-12 border-[1.5px] border-line bg-white text-lg text-accent'
        }`}
      >
        {children}
      </span>
      {label}
    </button>
  );
}

/** Read out on the review page when every question in the session was answered. */
export const SESSION_DONE_LINE = "That's this session's questions done. Nicely done.";

/** One segment per question in session order, coloured by the grade given this session. */
export const GradeBar = memo(function GradeBar({
  questions,
  given,
  current,
  waiting,
}: {
  questions: CatechismQuestion[];
  given: Map<number, Level>;
  /** Index of the question being asked, drawn taller. */
  current?: number;
  /** The current question has no grade yet: outlined. */
  waiting?: boolean;
}) {
  return (
    <div className={`flex h-[9px] items-center ${questions.length <= 40 ? 'gap-[3px]' : ''}`} aria-hidden>
      {questions.map((q, i) => {
        const g = given.get(q.id);
        const isCurrent = i === current;
        return (
          <span
            key={q.id}
            className={`flex-1 rounded-sm transition-colors duration-500 ${isCurrent ? 'h-[9px]' : 'h-[5px]'} ${
              isCurrent && waiting ? 'bg-white shadow-[inset_0_0_0_2px_#3d5a80]' : g ? MARK_STYLE[g].fill : 'bg-[#e4e1da]'
            }`}
          />
        );
      })}
    </div>
  );
});

/**
 * On a wide screen, beside the session: every question in it, the one being asked marked and each
 * answered one with its medal's colour, so the screen's spare width shows where the session has got to.
 * The review page (SessionSummary.tsx) keeps it in the same place.
 */
export const SessionRail = memo(function SessionRail({
  questions,
  given,
  current,
  onPick,
}: {
  questions: CatechismQuestion[];
  given: Map<number, Level>;
  /** The question being asked; none on the review page. */
  current?: number;
  /** On the review page, clicking a question shows its answer there. */
  onPick?: (id: number) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (current !== undefined) listRef.current?.children[current]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [current]);
  return (
    <aside aria-label="Questions in this session" className="hidden h-full w-[300px] flex-none flex-col pb-[130px] pt-6 lg:flex">
      <h2 className="mb-2 px-3 text-[11px] uppercase tracking-[1.2px] text-muted">
        Questions · {given.size} of {questions.length} answered
      </h2>
      <ol ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
        {questions.map((q, i) => {
          const g = given.get(q.id);
          return (
            <li key={q.id} aria-current={i === current ? 'step' : undefined}>
              <button
                type="button"
                onClick={onPick && (() => onPick(q.id))}
                disabled={!onPick}
                className={`flex w-full items-start gap-2.5 rounded-lg border-0 px-3 py-2 text-left text-sm leading-snug disabled:cursor-default ${
                  onPick ? 'press-tint cursor-pointer' : ''
                } ${i === current ? 'bg-accent/10 text-ink' : g ? 'bg-transparent text-ink' : 'bg-transparent text-muted'}`}
              >
                <span className="mt-px flex h-[18px] w-[18px] flex-none items-center justify-center">
                  {g ? (
                    <Medal level={g} size={18} />
                  ) : (
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${i === current ? 'bg-white shadow-[inset_0_0_0_2px_#3d5a80]' : 'bg-[#e4e1da]'}`}
                      aria-hidden
                    />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="text-accent">{q.id}.</span> {q.question}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
});

export function HandsFreeMode({
  title,
  questions,
  introFrom,
  keepDock,
  onExit,
}: {
  /** The question set's name, shown at the top of the session. */
  title: string;
  questions: CatechismQuestion[];
  /** Where Home's Jump in button shrank to: the session opens by carrying it into its circle. */
  introFrom?: DOMRect | null;
  /** The opening keeps the bottom bar in place and only fades its buttons in (coming from the review page). */
  keepDock?: boolean;
  /** completed: every question was answered (not ended early with End). */
  onExit: (answers: SessionAnswer[], completed?: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('off');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<Grade | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false); // the keyboard is up on the edit screen
  // Persistent (session-long) fallback, shown as the text box's placeholder.
  const [degraded, setDegraded] = useState<'' | 'no-mic' | 'stt-down'>('');
  // Why the first transcription failed, shown under the text box so a phone's failure can be read off its screen.
  const [sttDetail, setSttDetail] = useState('');
  const [typeFallback, setTypeFallback] = useState(false); // two misses in a row: typing instead
  // The ring: fills during silence while listening, counts down to the next question on a result.
  const [ring, setRing] = useState(0);
  const [muted, setMuted] = useState(false); // listening: tapped to mute
  const [paused, setPaused] = useState(false); // result: tapped to pause the countdown
  const [sheetOpen, setSheetOpen] = useState(false);
  const [resultView, setResultView] = useState<'mid' | 'compact'>('mid');
  // Settings in force for the current question; the sheet's changes apply from the next.
  const [applied, setApplied] = useState<Settings>(loadSettings);
  const appliedRef = useRef(applied);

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

  const { record, addFeedback, answers } = useSessionLog();

  const listenerRef = useRef<TriggerListener | null>(null);
  const commandRef = useRef<(command: VoiceCommand) => void>(() => {});
  const saidDoneRef = useRef(false); // the answer was finished by saying "done" on its own

  const activeRef = useRef(false); // false once the session has been torn down
  const micAvailableRef = useRef(true); // false when getUserMedia was denied - session runs in type mode
  const sttDownRef = useRef(false); // true once /api/transcribe has failed - skip recording, go straight to typing
  const loudestRef = useRef(0); // the loudest the mic got while listening to this answer
  const noAnswerCountRef = useRef(0); // consecutive misses on the current question
  const currentIndexRef = useRef(0);
  const hasSpokenRef = useRef(false);
  const listenStartRef = useRef(0);
  const silenceStartRef = useRef<number | null>(null);
  const captureFinishedRef = useRef(false); // guards against double-firing finishCapture
  const skipRequestedRef = useRef(false); // set while showing a result, when the user taps Next
  const onSkipRef = useRef<() => void>(); // wakes a result still waiting for its feedback sentence
  const mutedRef = useRef(false);
  const pausedRef = useRef(false);
  const sheetOpenRef = useRef(false);
  const heldSinceRef = useRef<number | null>(null); // when listening was last put on hold
  const resultTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const resultAtRef = useRef(0); // when the result appeared
  const turnRef = useRef(0); // changes with each question, so a superseded one stops
  // Plays the animation for skipping, restarting or moving on, around the change of question (set below).
  const moveRef = useRef<(kind: Move, go: () => Promise<void>) => Promise<void>>((_, go) => go());

  const question = questions[index];
  const isListening = phase === 'listening' || phase === 'capturing' || phase === 'stalled';

  const stopListener = useCallback(() => {
    listenerRef.current?.stop();
    listenerRef.current = null;
  }, []);

  const startListener = useCallback(() => {
    const stream = streamRef.current;
    // Voice commands ("done", "skip", ...) can be switched off in Options.
    // On an iPhone a second recorder on the same stream is the suspect for answers coming back empty, so no voice commands there.
    if (!appliedRef.current.sayDone || !stream || listenerRef.current || isAppleMobile()) return;
    listenerRef.current = startTriggerListener(stream, mimeTypeRef.current, (command) =>
      commandRef.current(command)
    );
  }, []);

  const teardownAudio = useCallback(() => {
    stopListener();
    vadRef.current?.stop();
    vadRef.current = null;
    if (recorderRef.current) {
      // A recorder already stopping has state 'inactive' but its onstop is still to come.
      recorderRef.current.onstop = null;
      if (recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    }
    recorderRef.current = null;
  }, [stopListener]);

  /**
   * Muting, or opening Settings, puts listening on hold: the recording pauses
   * (so nothing said meanwhile is graded or heard as a command) and the
   * silence clock stops. Picking up again carries on where it left off.
   */
  const syncHold = useCallback(() => {
    const held = mutedRef.current || sheetOpenRef.current;
    const recorder = recorderRef.current;
    if (!recorder || captureFinishedRef.current) return;
    const now = performance.now();
    if (held && recorder.state === 'recording') {
      recorder.pause();
      stopListener();
      heldSinceRef.current = now;
      setMicLevel(0);
    } else if (!held && recorder.state === 'paused') {
      recorder.resume();
      listenStartRef.current += now - (heldSinceRef.current ?? now);
      if (silenceStartRef.current !== null) silenceStartRef.current += now - (heldSinceRef.current ?? now);
      heldSinceRef.current = null;
      startListener();
    }
  }, [stopListener, startListener]);

  // Muting (the question being read, then listening) and pausing (the result)
  // both silence whatever is being read out; it carries on without sound.
  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    setSpeechMuted(mutedRef.current || pausedRef.current);
    syncHold();
  }, [syncHold]);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    setSpeechMuted(mutedRef.current || pausedRef.current);
  }, []);

  const setSheet = useCallback(
    (open: boolean) => {
      sheetOpenRef.current = open;
      setSheetOpen(open);
      syncHold();
      // With a mouse, typing carries on where it was once the sheet closes (after the sheet hands focus back to its button).
      if (!open && hasMouse() && phaseRef.current === 'editing') setTimeout(() => setTyping(true), 80);
    },
    [syncHold]
  );
  // Stable, so the memoised sheet doesn't redraw on every mic-level frame.
  const setSheetRef = useRef(setSheet);
  setSheetRef.current = setSheet;
  const closeSheet = useCallback(() => setSheetRef.current(false), []);

  // Cuts short whatever result is being read aloud (the Next button) and lets the loop advance.
  const requestSkip = useCallback(() => {
    if (skipRequestedRef.current) return;
    skipRequestedRef.current = true;
    logEvent({ kind: 'cut-short', q: questions[currentIndexRef.current].id });
    abortSpeech();
    onSkipRef.current?.();
  }, [questions]);

  /**
   * After a result: with Hands-free on, the ring counts down `ms` (stopping
   * while paused or while Settings is open); with it off, waits for Next.
   * Ends early on Next, or when the session ends.
   */
  const waitForNext = useCallback((ms: number | null) => {
    return new Promise<void>((resolve) => {
      let elapsed = 0;
      let last = performance.now();
      const tick = () => {
        const now = performance.now();
        if (!pausedRef.current && !sheetOpenRef.current) elapsed += now - last;
        last = now;
        if (ms !== null) setRing(Math.min(1, elapsed / ms));
        if (!activeRef.current || skipRequestedRef.current || (ms !== null && elapsed >= ms)) {
          resolve();
          return;
        }
        setTimeout(tick, 50);
      };
      tick();
    });
  }, []);

  const endSession = useCallback((completed = false) => {
    if (!activeRef.current) return; // already ended (a double tap, or End during the last result)
    activeRef.current = false;
    abortSpeech();
    setSpeechMuted(false);
    releaseWakeLock();
    teardownAudio();
    clearTimeout(resultTimerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setPhase('off');
    setMicLevel(0);
    onExit(answers(), completed);
  }, [teardownAudio, releaseWakeLock, onExit, answers]);

  // Safety net if the user navigates away or switches modes mid-session.
  useEffect(() => {
    return () => {
      activeRef.current = false;
      abortSpeech();
      setSpeechMuted(false);
      clearTimeout(resultTimerRef.current);
      vadRef.current?.stop();
      listenerRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const finishCapture = useCallback((outcome: 'answered' | 'no-answer') => {
    if (captureFinishedRef.current) return;
    // Submit tapped the instant listening began: too short a clip to transcribe.
    if (outcome === 'answered' && performance.now() - listenStartRef.current < 500) outcome = 'no-answer';
    captureFinishedRef.current = true;

    vadRef.current?.stop();
    vadRef.current = null;
    stopListener();
    setMicLevel(0);
    setRing(0);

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

  const startCapture = useCallback(async () => {
    if (!streamRef.current) return;
    // On an iPhone, playing the question's audio leaves the open mic recording silence while
    // it still reports itself live; a new stream hears again. So each listen opens a new one.
    // The old one is let go first: opened beside it, the new stream shares its capture and goes
    // silent too once the old one is stopped (the mic test opens them in this order, and hears).
    const turn = turnRef.current;
    streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const fresh = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    if (!activeRef.current || turn !== turnRef.current) {
      fresh?.getTracks().forEach((t) => t.stop());
      return;
    }
    if (!fresh) {
      // The mic can't be opened again (permission taken back, or in use elsewhere): carry on typed.
      micAvailableRef.current = false;
      setDegraded('no-mic');
      startTyping();
      return;
    }
    streamRef.current = fresh;
    const stream = fresh;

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
    heldSinceRef.current = null;
    listenStartRef.current = performance.now();
    loudestRef.current = 0;
    const { trailingSilenceMs, noSpeechMs, maxRecordingMs } = listenTimings(
      appliedRef.current.listenWait
    );

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorderRef.current = recorder;
    recorder.start();
    setRing(0);
    setPhase('listening');
    startListener();
    syncHold(); // Settings may already be open

    vadRef.current = startVoiceActivityMonitor(stream, (rms) => {
      if (!activeRef.current || captureFinishedRef.current) return;
      if (recorder.state !== 'recording') return; // on hold
      setMicLevel(rms);
      loudestRef.current = Math.max(loudestRef.current, rms);

      const now = performance.now();
      const speaking = rms > CFG.speechRmsThreshold;
      listenerRef.current?.sample(speaking, now);

      if (speaking) {
        if (!hasSpokenRef.current) {
          hasSpokenRef.current = true;
          setPhase('capturing');
        }
        silenceStartRef.current = null;
        setRing(0);
      } else if (hasSpokenRef.current) {
        // They've spoken at least once - watch for them trailing off.
        if (silenceStartRef.current === null) silenceStartRef.current = now;
        else if (trailingSilenceMs !== null) {
          setRing(Math.min(1, (now - silenceStartRef.current) / trailingSilenceMs));
          if (now - silenceStartRef.current > trailingSilenceMs) {
            finishCapture('answered');
            return;
          }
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
  }, [finishCapture, startListener, syncHold]);

  // Opens the session's mic. A refusal is remembered: the session carries on typed and doesn't ask again.
  const openMic = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!activeRef.current) {
        // Ended while the permission prompt was up.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      micAvailableRef.current = true;
    } catch (err) {
      console.error(err);
      // No mic (denied, or an insecure context on a phone). The session still
      // runs - questions are read aloud and answers are typed.
      micAvailableRef.current = false;
      setDegraded('no-mic');
    }
  }, []);

  // The edit screen, empty: for typing when there's no mic or no transcription, or answers are typed.

  // On a phone, tapping the box brings up the keyboard (it can't be opened outside a tap on iOS).
  // With a mouse the box is ready to type in straight away, unless `focus` is false.
  const startTyping = useCallback((focus = hasMouse()) => {
    setDraft('');
    setTyping(focus);
    setPhase('editing');
  }, []);

  const goToQuestion = useCallback(
    // retry: asking the same question again after a miss, which keeps the miss count.
    async (qIndex: number, retry = false) => {
      if (!activeRef.current) return;
      const turn = ++turnRef.current;
      currentIndexRef.current = qIndex;
      appliedRef.current = loadSettings();
      setApplied(appliedRef.current);
      setIndex(qIndex);
      setResult(null);
      setDraft('');
      setTyping(false);
      setTypeFallback(false);
      setRing(0);
      setResultView('mid');
      clearTimeout(resultTimerRef.current);
      mutedRef.current = false;
      setMuted(false);
      pausedRef.current = false;
      setPaused(false);
      setSpeechMuted(false);
      skipRequestedRef.current = false;
      if (!retry) noAnswerCountRef.current = 0;
      setPhase('asking');

      // The next question's audio is fetched while this one is asked and answered.
      prefetchSpeech(questions[qIndex + 1]?.question);
      await speak(questions[qIndex].question);
      if (!activeRef.current || turn !== turnRef.current) return; // skipped while reading
      // Answer by can change mid-session: Type lets go of the mic, Speak opens it again.
      if (appliedRef.current.answerStyle === 'type') {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      } else if (!streamRef.current && micAvailableRef.current && !sttDownRef.current) {
        await openMic();
        if (!activeRef.current || turn !== turnRef.current) return;
      }
      if (micAvailableRef.current && streamRef.current && !sttDownRef.current) void startCapture();
      else startTyping(); // typed answers, no mic, or STT is down - type the answer
    },
    [startCapture, startTyping, openMic, questions]
  );

  const handleNoAnswer = useCallback(async () => {
    noAnswerCountRef.current += 1;
    // After a second miss on the same question, stop re-asking into the void -
    // offer to type it instead.
    if (noAnswerCountRef.current >= 2) {
      setTypeFallback(true);
      startTyping(false); // leaves "Try speaking again" in view
      await speak('Still not catching that. You can type the answer instead.');
      return;
    }
    setPhase('no-answer');
    const turn = turnRef.current;
    await speak("I didn't catch that. Let's try again.");
    if (!activeRef.current || turn !== turnRef.current) return; // skipped meanwhile
    await goToQuestion(currentIndexRef.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goToQuestion, startTyping]);

  // Everything downstream of "we have a scored answer" - shared by the spoken
  // path (handleAnswer) and the edit screen (submitDraft).
  const presentResult = useCallback(
    async (scored: Grade, answerText: string, box = false) => {
      const q = questions[currentIndexRef.current];
      const settings = appliedRef.current;
      setTyping(false);
      setResult(scored);
      setRing(0);
      setResultView('mid');
      setPhase('result');
      resultAtRef.current = performance.now();

      record(q, scored, answerText, box);
      // The review page reads this out on arrival: fetch it now so it starts at once.
      if (currentIndexRef.current === questions.length - 1) prefetchSpeech(SESSION_DONE_LINE);

      // The medal sits in the middle a moment, then makes room for the chips.
      const settleAt = performance.now() + (settings.feedbackLevel === 'none' ? 900 : 2400);
      if (settings.feedbackLevel !== 'none') {
        resultTimerRef.current = setTimeout(() => setResultView('compact'), 1500);
      }

      // Read the result aloud (hands-free is meant to work with the screen
      // off). Any of it can be cut short by tapping Next.
      skipRequestedRef.current = false;

      // Next must work while a feedback sentence is still being fetched (up to 7s).
      const skipped = new Promise<[]>((resolve) => (onSkipRef.current = () => resolve([])));
      const utterances = await Promise.race([skipped, resultUtterances(
        scored,
        q.answer,
        answerText,
        settings.feedbackLevel,
        settings.readAnswer,
        (feedback) => {
          addFeedback(q.id, feedback);
          setResult((cur) => (cur ? { ...cur, feedback } : cur));
        }
      )]);
      onSkipRef.current = undefined;
      if (!activeRef.current) return;

      for (const u of utterances) {
        if (!activeRef.current || skipRequestedRef.current) break;
        await speak(u.text, u.rate ? { rate: u.rate } : undefined);
      }
      // The countdown starts once the medal has stopped moving.
      while (activeRef.current && !skipRequestedRef.current && performance.now() < settleAt) {
        await new Promise((r) => setTimeout(r, 50));
      }
      await waitForNext(
        settings.handsFree ? CFG.resultCountdownMs[settings.feedbackLevel] : null
      );

      skipRequestedRef.current = false;
      if (!activeRef.current) return;

      if (currentIndexRef.current < questions.length - 1) {
        await moveRef.current('next', () => goToQuestion(currentIndexRef.current + 1));
      } else {
        recordSessionComplete();
        endSession(true); // the review page says the session is done
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [goToQuestion, endSession, questions, waitForNext]
  );

  const handleAnswer = useCallback(async () => {
    const q = questions[currentIndexRef.current];
    const turn = turnRef.current;
    setPhase('transcribing');
    let heard: string;
    const mimeType = mimeTypeRef.current || 'audio/webm';
    const recorded = new Blob(chunksRef.current, { type: chunksRef.current[0]?.type || mimeType });
    const { blob, head } = await labelAudio(recorded);
    const track = streamRef.current?.getAudioTracks()[0];
    const facts = `${blob.size} bytes in ${chunksRef.current.length} pieces; listened ${((performance.now() - listenStartRef.current) / 1000).toFixed(1)} s, loudest ${loudestRef.current.toFixed(3)}, mic ${track ? `${track.readyState}${track.muted ? ', muted' : ''}` : 'closed'}, voice commands ${listenerRef.current ? 'on' : 'off'}; asked for ${mimeType}, recorder says ${recorderRef.current?.mimeType || 'nothing'}, labelled ${blob.type}; starts ${head || 'empty'}`;
    // A recording with no sound in it (a few bytes of file ending) isn't the service being down:
    // ask again, and after a second miss offer typing, as for any answer not heard.
    if (blob.size < MIN_RECORDING_BYTES) {
      setSttDetail(`Nothing was recorded (${facts})`);
      await handleNoAnswer();
      return;
    }
    try {
      heard = await transcribeAudio(blob, `answer.${extensionForMimeType(blob.type || mimeType)}`, q.id);
    } catch (err) {
      console.error(err);
      setSttDetail(`${err instanceof Error ? err.message : String(err)} (${facts})`);
      // The service said the file itself was no good: that is this recording, not an outage.
      if (err instanceof TranscribeError && err.status === 400) {
        if (activeRef.current && turn === turnRef.current) await handleNoAnswer();
        return;
      }
      if (!activeRef.current || turn !== turnRef.current) return;
      // Transcription service unreachable (rate limit / outage). Stop recording
      // for the rest of the session and let them type - the diff and scoring
      // are identical either way.
      sttDownRef.current = true;
      setDegraded((d) => d || 'stt-down');
      // Nothing is recorded from here on, so let go of the mic (the phone's "in use" light).
      teardownAudio();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      startTyping();
      return;
    }
    if (!activeRef.current || turn !== turnRef.current) return; // skipped or restarted meanwhile
    const { text, found: saidDone } = stripTriggerPhrase(heard, { bare: saidDoneRef.current });

    // Groq reached but returned nothing usable - treat as a miss. Just "I'm
    // done" is different: they don't know it, so grade it and move on.
    if (!text.trim() && !saidDone) {
      await handleNoAnswer();
      return;
    }

    noAnswerCountRef.current = 0;
    if (appliedRef.current.answerStyle === 'review' && text.trim()) {
      setDraft(text);
      setPhase('editing');
      return;
    }
    await presentResult(gradeAnswer(q, text), text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentResult, handleNoAnswer, startTyping, teardownAudio, questions]);

  const startSession = useCallback(async () => {
    activeRef.current = true;
    // Typed answers never open the mic.
    if (loadSettings().answerStyle !== 'type') await openMic();
    if (!activeRef.current) return;
    void acquireWakeLock(); // keep the screen on for the whole session
    await goToQuestion(0);
  }, [goToQuestion, acquireWakeLock, openMic]);

  // The first question's audio is fetched while the session opens.
  useEffect(() => prefetchSpeech(questions[0]?.question), [questions]);

  // From Jump in, the opening animation plays first; null once it has finished.
  const [intro, setIntro] = useState(() =>
    introFrom && questions.length && !matchMedia('(prefers-reduced-motion: reduce)').matches ? introFrom : null
  );

  // The session starts as soon as it opens, or once the opening animation ends, so
  // the first question isn't read over it. The tap that opened it has already
  // unlocked audio (primeVoices). The timer lets React's development double mount
  // cancel the first start.
  useEffect(() => {
    if (!questions.length || intro) return;
    const timer = setTimeout(() => void startSession(), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro === null]);

  const submitDraft = useCallback(async () => {
    const text = draft.trim();
    if (!text) return;
    noAnswerCountRef.current = 0;
    await presentResult(gradeAnswer(questions[currentIndexRef.current], text), text, true);
  }, [draft, questions, presentResult]);

  // Throws the current answer away and asks the question again (voice command "restart").
  const repeatQuestion = useCallback(() => {
    logEvent({ kind: 'restart', q: questions[currentIndexRef.current].id });
    abortSpeech();
    teardownAudio();
    void moveRef.current('restart', () => goToQuestion(currentIndexRef.current));
  }, [goToQuestion, teardownAudio, questions]);

  // Moves on without grading this question.
  const skipQuestion = useCallback(() => {
    // Not once the answer is being checked.
    if (phase === 'transcribing' || phase === 'result' || (isListening && captureFinishedRef.current)) return;
    logEvent({ kind: 'skip', q: questions[currentIndexRef.current].id });
    abortSpeech();
    teardownAudio();
    if (currentIndexRef.current < questions.length - 1) {
      void moveRef.current('skip', () => goToQuestion(currentIndexRef.current + 1));
    } else {
      endSession();
    }
  }, [goToQuestion, teardownAudio, endSession, questions, phase, isListening]);

  commandRef.current = (command) => {
    if (!activeRef.current) return;
    if (command === 'done') {
      saidDoneRef.current = true;
      finishCapture('answered');
    } else if (command === 'skip') skipQuestion();
    else if (command === 'restart') repeatQuestion();
    else endSession();
  };

  // The big button in the middle of the bottom controls: Submit, or Next on a result.
  const primary = () => {
    if (isListening) finishCapture('answered');
    else if (phase === 'editing') void submitDraft();
    // Submit becomes Next in place: a double tap on Submit shouldn't skip the result.
    else if (phase === 'result' && performance.now() - resultAtRef.current > 600) requestSkip();
  };
  // On a computer, Enter does the same, unless a button, box or the Options sheet has the keyboard.
  const primaryRef = useRef(primary);
  primaryRef.current = primary;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || sheetOpenRef.current) return;
      if ((e.target as HTMLElement).closest?.('button, a, input, textarea, select, [role=button], [role=textbox], [role=dialog]')) return;
      e.preventDefault();
      primaryRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // The tapped dock button's icon acts out what it does (the circle turns back, the arrows dart on).
  const spin = (e: React.MouseEvent<HTMLButtonElement>, frames: Keyframe[], duration: number) => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      e.currentTarget.querySelector('svg')?.animate(frames, { duration, easing: 'cubic-bezier(.45,0,.2,1)' });
    }
  };

  const tapStage = () => {
    if (isListening || phase === 'asking') toggleMute();
    else if (phase === 'result') togglePause();
  };
  // The same as tapping the middle, for keyboard and screen-reader users.
  const stageAction = isListening || phase === 'asking'
    ? { label: muted ? 'Unmute' : 'Mute', pressed: muted }
    : phase === 'result'
      ? applied.handsFree
        ? { label: paused ? 'Resume countdown' : 'Pause countdown', pressed: paused }
        : { label: paused ? 'Unmute' : 'Mute', pressed: paused }
      : null;

  // --- layout -----------------------------------------------------------------
  // The circle moves between three places, so it is positioned from measured sizes.
  const stageRef = useRef<HTMLDivElement>(null);
  const bigQRef = useRef<HTMLDivElement>(null);
  const smallQRef = useRef<HTMLDivElement>(null);
  // w is 0 until measured; the circle isn't drawn before then, or its transition
  // would slide it from a guessed place to the measured one.
  const [box, setBox] = useState({ w: 0, h: 0, bigQ: 0, smallQ: 0 });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () =>
      setBox({
        w: stage.clientWidth,
        h: stage.clientHeight,
        bigQ: bigQRef.current?.offsetHeight ?? 0,
        smallQ: smallQRef.current?.offsetHeight ?? 0,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    if (bigQRef.current) observer.observe(bigQRef.current); // the question reflows when the font loads
    return () => observer.disconnect();
  }, [question, phase === 'off']);

  // --- opening animation (from Jump in) ---------------------------------------
  // The dot the button became glides to the middle and opens into a loader ring
  // under the set's name. The ring fills once, the name lifts into the top bar, and
  // the ring grows into the listening circle. Times are in ms from the session opening.
  const titleRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const segsRef = useRef<HTMLDivElement>(null);
  const qBlockRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const loaderRef = useRef<SVGSVGElement>(null);
  const loaderFillRef = useRef<SVGCircleElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLDivElement>(null);
  const measured = box.w > 0;

  useLayoutEffect(() => {
    if (!intro || !measured) return;
    const [title, count, segs, qBlock, orbEl, dot, ring, loader, fill, name, sub] = [
      titleRef, countRef, segsRef, qBlockRef, orbRef, dotRef, ringRef, loaderRef, loaderFillRef, nameRef, subRef,
    ].map((r) => r.current);
    if (!title || !count || !segs || !qBlock || !orbEl || !dot || !ring || !loader || !fill || !name || !sub) return;
    const ease = 'cubic-bezier(.45,0,.2,1)';
    const glide = 'cubic-bezier(.3,0,.1,1)';
    const made: Animation[] = [];
    // `both` holds the first frame until it starts and the last after; the session's
    // own parts use `backwards`, so they go back to their normal styles afterwards.
    // Later steps on an element go with `forwards`, so they don't override earlier ones before they start.
    const run = (el: Element, frames: Keyframe[], duration: number, delay = 0, fill: FillMode = 'both', easing = ease) => {
      const a = el.animate(frames, { duration, delay, easing, fill });
      // Otherwise the browser drops a finished step as soon as a later step on the
      // same property exists, even one that hasn't started yet.
      a.persist();
      made.push(a);
    };
    const show = (el: Element, at: number, fill: FillMode = 'forwards') => run(el, [{ opacity: 0 }, { opacity: 1 }], 1, at, fill);
    const hide = (el: Element, at: number) => run(el, [{ opacity: 1 }, { opacity: 0 }], 1, at, 'forwards');
    const rect = (r: DOMRect, inset = 0) => ({
      left: `${r.left + inset}px`, top: `${r.top + inset}px`, width: `${r.width - 2 * inset}px`, height: `${r.height - 2 * inset}px`,
    });
    const from = rect(intro);
    const loaderBox = rect(loader.getBoundingClientRect(), 2); // the svg's stroke sits 2px in
    const orbBox = rect(orbEl.getBoundingClientRect());
    // Measured before anything moves them.
    const n = name.getBoundingClientRect();
    const t = title.getBoundingClientRect();

    // 0–460: the dot glides up and opens into the empty loader ring.
    run(dot, [
      { ...from, opacity: 1, background: '#3d5a80', boxShadow: 'inset 0 0 0 0 #e4e1da' },
      { ...loaderBox, opacity: 1, background: 'rgba(61,90,128,0)', boxShadow: 'inset 0 0 0 4px #e4e1da' },
    ], 460, 0, 'both', glide);
    hide(dot, 460);
    show(loader, 460);
    // 460–1460: the set's name, then the ring fills once.
    run(name, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 360, 460);
    run(sub, [{ opacity: 0 }, { opacity: 1 }], 360, 540);
    run(fill, [{ strokeDashoffset: 176 }, { strokeDashoffset: 0 }], 900, 560, 'both', 'cubic-bezier(.4,0,.6,1)');
    // 1460–1980: the name lifts into the top bar; the ring grows into the listening circle.
    const dx = t.left - n.left;
    const dy = t.top + t.height / 2 - (n.top + n.height / 2);
    run(name, [
      { transform: 'none', color: '#2a2a2a' },
      { transform: `translate(${dx}px, ${dy}px) scale(${t.height / n.height})`, color: '#888888' },
    ], 440, 1460, 'forwards');
    run(sub, [{ opacity: 1 }, { opacity: 0 }], 160, 1460, 'forwards');
    hide(loader, 1460);
    run(ring, [
      { ...loaderBox, opacity: 1, boxShadow: 'inset 0 0 0 4px #3d5a80' },
      { ...orbBox, opacity: 1, boxShadow: 'inset 0 0 0 6px #e4e1da' },
    ], 520, 1460, 'forwards', glide);
    show(title, 1900, 'both'); // nothing else hides it before then
    hide(name, 1900);
    run(count, [{ opacity: 0 }, { opacity: 1 }], 260, 1660, 'backwards');
    const bars = [...segs.children[0].children];
    // Segments drop in one after another, overshooting a little as they land; all
    // done by 2340, before the animation ends.
    const step = Math.min(40, 400 / bars.length);
    bars.forEach((el, i) =>
      run(el, [
        { opacity: 0, transform: 'translateY(-16px) scale(.4, 2)' },
        { opacity: 1, transform: 'translateY(3px) scale(1.1, .8)', offset: 0.6 },
        { opacity: 1, transform: 'none' },
      ], 340, 1600 + i * step, 'backwards', 'cubic-bezier(.3,.7,.4,1)')
    );
    const dock = dockRef.current;
    if (dock) {
      const fade = (el: Element) => run(el, [{ opacity: 0 }, {}], 300, 1660, 'backwards');
      if (keepDock) [...dock.children].forEach(fade);
      else fade(dock);
    }
    // 1980–2360: the real circle takes over, then the question appears.
    run(orbEl, [{ opacity: 0 }, { opacity: 1 }], 250, 1980, 'backwards');
    hide(ring, 2230);
    run(qBlock, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 380, 1980, 'backwards');

    const done = setTimeout(() => setIntro(null), 2360);
    return () => {
      clearTimeout(done);
      made.forEach((a) => a.cancel());
    };
  }, [intro, measured]);

  // --- moving between questions, and the grade ----------------------------------
  // Each action moves differently:
  //  skip:    the question flicks off to the left like a card; the next slides in from the right.
  //  restart: the question blurs away as the circle spins back a full turn, then is drawn
  //           in again from left to right.
  //  next:    the medal arcs up into this question's segment of the bar, which bounces as it
  //           lands, while the page lifts away; the next question rises from below.
  const medalRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<HTMLDivElement>(null);
  const gradeRef = useRef<HTMLDivElement>(null);
  const movingRef = useRef(false);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const POP = 'cubic-bezier(.3,1.5,.5,1)';

  moveRef.current = async (kind, go) => {
    const q = qBlockRef.current;
    const stage = stageRef.current;
    if (!q || !stage || reduced()) return go();
    if (movingRef.current) return;
    movingRef.current = true;
    const held: Animation[] = [];
    const hold = (el: Element, frames: Keyframe[], duration: number, easing = 'cubic-bezier(.45,0,.7,.4)') => {
      const a = el.animate(frames, { duration, easing, fill: 'forwards' });
      held.push(a);
      return a.finished;
    };
    const waits: Promise<unknown>[] = [];

    if (kind === 'skip') {
      waits.push(hold(q, [{}, { opacity: 0, transform: 'translateX(-75%) rotate(-6deg)' }], 260));
    } else if (kind === 'restart') {
      waits.push(hold(q, [{}, { opacity: 0, filter: 'blur(6px)', transform: 'scale(.96)' }], 280));
      orbRef.current?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], {
        duration: 650,
        easing: 'cubic-bezier(.45,0,.2,1)',
      });
    } else {
      // Everything on the page but the circle flicks off to the left, as Skip does.
      [...stage.children]
        .filter((el) => !el.contains(orbRef.current))
        .forEach((el) => waits.push(hold(el, [{}, { opacity: 0, transform: 'translateX(-75%) rotate(-6deg)' }], 260)));
      const medal = medalRef.current;
      const seg = segsRef.current?.children[0]?.children[currentIndexRef.current];
      if (medal && seg) {
        const a = medal.getBoundingClientRect();
        const b = seg.getBoundingClientRect();
        const fly = document.createElement('div');
        fly.className = `${[...medal.classList].find((c) => c.startsWith('medal-'))} pointer-events-none fixed z-[30] rounded-full`;
        Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
        document.body.appendChild(fly);
        // Hidden while its copy flies; let go only once its own fade-out (600ms) is over.
        const hide = medal.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
        setTimeout(() => hide.cancel(), 1400);
        const dx = b.left + b.width / 2 - (a.left + a.width / 2);
        const dy = b.top + b.height / 2 - (a.top + a.height / 2);
        waits.push(
          fly
            .animate(
              [
                { transform: 'none' },
                { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(.42)`, offset: 0.5 },
                { transform: `translate(${dx}px, ${dy}px) scale(${b.height / a.height})`, opacity: 0.85 },
              ],
              { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)' }
            )
            .finished.then(() => {
              fly.remove();
              seg.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(2.4)', offset: 0.4 }, { transform: 'scaleY(1)' }], {
                duration: 380,
                easing: POP,
              });
            })
        );
      }
    }

    await Promise.all(waits);
    const going = go();
    // Let the next question draw before bringing it in.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    held.forEach((a) => a.cancel());
    const enter: Record<Move, [Keyframe[], number, string]> = {
      skip: [[{ opacity: 0, transform: 'translateX(45%)' }, {}], 440, 'cubic-bezier(.2,.9,.3,1.08)'],
      restart: [[{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 700, 'cubic-bezier(.3,0,.2,1)'],
      next: [[{ opacity: 0, transform: 'translateX(45%)' }, {}], 440, 'cubic-bezier(.2,.9,.3,1.08)'],
    };
    const [frames, duration, easing] = enter[kind];
    q.animate(frames, { duration, easing });
    movingRef.current = false;
    return going;
  };

  // Submitting a spoken answer: the circle draws in a breath and two rings ripple out from it.
  useEffect(() => {
    const orbEl = orbRef.current;
    const burst = burstRef.current;
    if (phase !== 'transcribing' || !orbEl || !burst || reduced()) return;
    orbEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(.93)', offset: 0.35 }, { transform: 'scale(1)' }], {
      duration: 420,
      easing: 'cubic-bezier(.45,0,.2,1)',
    });
    [0, 180].forEach((delay) => {
      const ring = document.createElement('span');
      ring.className = 'absolute inset-0 rounded-full border-[3px] border-accent';
      burst.appendChild(ring);
      ring
        .animate([{ opacity: 0.6, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.5)' }], {
          duration: 800,
          delay,
          easing: 'cubic-bezier(.2,.8,.3,1)',
          fill: 'backwards',
        })
        .finished.then(() => ring.remove());
    });
  }, [phase]);

  // The grade: as the medal settles, sparks in its colours burst out from it and the
  // grade's name springs up into focus. No grade gets no sparks and drops in quietly.
  const gradeLevel = phase === 'result' ? result?.level : undefined;
  useEffect(() => {
    const grade = gradeRef.current;
    const burst = burstRef.current;
    if (!gradeLevel || !grade || !burst || reduced()) return;
    const [name, blurbEl] = [...grade.children];
    if (gradeLevel === 'none') {
      name?.animate([{ opacity: 0, transform: 'translateY(-12px)' }, {}], { duration: 420, delay: 420, easing: 'ease-out', fill: 'backwards' });
    } else {
      name?.animate(
        [
          { opacity: 0, transform: 'translateY(16px) scale(.8)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'scale(1.08)', filter: 'blur(0)', offset: 0.65 },
          { transform: 'none' },
        ],
        { duration: 560, delay: 420, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' }
      );
      const SPARKS: Record<Exclude<Level, 'none'>, [number, string, string]> = {
        gold: [14, '#e0ac10', '#f7d774'],
        silver: [10, '#a9bfd3', '#e9edf1'],
        bronze: [7, '#a45d2b', '#d08a52'],
      };
      const [count, c1, c2] = SPARKS[gradeLevel];
      for (let i = 0; i < count; i++) {
        const spark = document.createElement('span');
        const size = i % 3 ? 7 : 5;
        spark.className = 'absolute rounded-full';
        Object.assign(spark.style, {
          left: `calc(50% - ${size / 2}px)`,
          top: `calc(50% - ${size / 2}px)`,
          width: `${size}px`,
          height: `${size}px`,
          background: i % 2 ? c1 : c2,
        });
        burst.appendChild(spark);
        const angle = (i / count) * 2 * Math.PI + Math.random() * 0.4;
        const r = 98 + Math.random() * 22; // just past the medal's edge
        spark
          .animate(
            [
              { opacity: 0, transform: 'translate(0, 0) scale(1)' },
              { opacity: 1, offset: 0.15 },
              { opacity: 0, transform: `translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r}px) scale(.3)` },
            ],
            { duration: 750, delay: 500 + Math.random() * 80, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }
          )
          .finished.then(() => spark.remove());
      }
    }
    blurbEl?.animate([{ opacity: 0, transform: 'translateY(8px)' }, {}], { duration: 380, delay: 640, easing: 'ease-out', fill: 'backwards' });
  }, [gradeLevel, phase]);

  const listenEnd = 40 + 30 + box.bigQ; // bottom of the question while listening
  const resultEnd = 22 + 20 + box.smallQ; // bottom of the shrunk question
  const orbs: Record<'listen' | 'mid' | 'compact', Orb> = {
    listen: { cx: box.w / 2, cy: Math.max(box.h - 122, listenEnd + 112), s: 176, rw: 6, gap: 18 },
    mid: { cx: box.w / 2, cy: Math.max(box.h * 0.45, resultEnd + 40 + 75), s: 150, rw: 6, gap: 10 },
    compact: { cx: 60, cy: resultEnd + 22 + 34, s: 68, rw: 4, gap: 6 },
  };
  const orb = phase === 'result' ? orbs[resultView] : orbs.listen;
  // The question shrinks to the top; with a mouse it stays small while answering, rather than jumping as the box gains and loses focus.
  const small = phase === 'result' || typing || (phase === 'editing' && hasMouse());
  const grey = ((isListening || phase === 'asking') && muted) || (phase === 'result' && paused);

  // One segment per question in session order, coloured by this session's grade.
  // Rebuilt only when an answer is added, not on every mic-level frame.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const given = useMemo(() => new Map(answers().map((a) => [a.question.id, a.result.level])), [index, phase, answers]);

  if (!questions.length) {
    return (
      <div>
        <p className="mb-3 text-[15px] text-[#555]">No questions available for this session.</p>
        <button onClick={() => onExit([])} className="mt-3 w-full cursor-pointer border-0 bg-transparent py-3 text-sm text-muted">
          ← Back to Home
        </button>
      </div>
    );
  }

  const level = result?.level;
  const label = level ? LEVEL_LABELS[level] : '';
  const blurb = level ? LEVEL_BLURBS[level] : '';
  const placeholder =
    degraded === 'no-mic'
      ? 'No microphone — type your answer'
      : degraded === 'stt-down'
        ? 'Can’t reach the transcription service — type your answer'
        : 'Type your answer…';

  return (
    // On a wide screen the session's questions are listed beside it (SessionRail).
    <div className="fixed inset-0 z-10 bg-page lg:flex lg:justify-center lg:gap-12 lg:px-10">
      {questions.length > 1 && <SessionRail questions={questions} given={given} current={index} />}
      <div className="relative mx-auto flex h-full max-w-[420px] flex-col lg:mx-0 lg:max-w-[640px] lg:flex-1">
        {/* Top: section, count and one bar segment per question */}
        <div className="flex-none px-[22px] pt-4">
          <div className="mb-3.5 flex items-center justify-between text-[13px] text-muted">
            <span ref={titleRef} className="truncate pr-3">{title}</span>
            <span ref={countRef} className="flex flex-none items-center gap-2.5">
              <span className="tabular-nums">
                {index + 1} / {questions.length}
              </span>
              <button
                onClick={() => setSheet(true)}
                aria-label="Options"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line bg-white text-accent"
              >
                <Ellipsis size={20} {...ICON} />
              </button>
            </span>
          </div>
          <div ref={segsRef}>
            <GradeBar questions={questions} given={given} current={index} waiting={phase !== 'result'} />
          </div>
        </div>

        {/* The middle: tap to mute while listening, or to pause the countdown on a result */}
        <div
          ref={stageRef}
          onClick={tapStage}
          className={`relative flex-1 ${phase === 'editing' ? 'overflow-y-auto' : 'cursor-pointer overflow-hidden'}`}
        >
          {stageAction && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                tapStage();
              }}
              aria-pressed={stageAction.pressed}
              className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:left-1/2 focus-visible:top-2 focus-visible:z-20 focus-visible:-translate-x-1/2 focus-visible:rounded-full focus-visible:bg-accent focus-visible:px-3 focus-visible:py-1 focus-visible:text-sm focus-visible:text-white"
            >
              {stageAction.label}
            </button>
          )}
          {/* Hidden copies of the question at both sizes, to measure */}
          <div className="invisible absolute inset-x-7 top-0" aria-hidden>
            <div ref={bigQRef} className="text-[34px] font-semibold leading-[1.2] tracking-[-0.3px] lg:text-[40px]">
              {question.question}
            </div>
            <div ref={smallQRef} className="text-xl font-semibold leading-[1.25] lg:text-2xl">
              {question.question}
            </div>
          </div>

          <div ref={qBlockRef} className={`absolute inset-x-7 transition-[top] ${MOVE} ${small ? 'top-[22px]' : 'top-10'}`}>
            <div
              className={`transition-all ${MOVE} ${small ? 'mb-1 text-xs' : 'mb-3 text-sm'} ${
                'text-muted'
              }`}
            >
              Question {question.id}
            </div>
            <h1
              className={`font-semibold transition-all ${MOVE} ${
                small ? 'text-xl leading-[1.25] lg:text-2xl' : 'text-[34px] leading-[1.2] tracking-[-0.3px] lg:text-[40px]'
              } ${grey ? 'text-[#6b6b6b]' : 'text-ink'}`}
            >
              {question.question}
            </h1>
            {phase === 'editing' && (
              <>
                <AnswerEditor
                  value={draft}
                  onChange={setDraft}
                  answer={question.answer}
                  typing={typing}
                  onTypingChange={setTyping}
                  onSubmit={() => void submitDraft()}
                  placeholder={placeholder}
                />
                {(degraded === 'stt-down' || typeFallback) && sttDetail && (
                  <p className="mt-2 break-words text-xs text-muted">Reason: {sttDetail}</p>
                )}
                {typeFallback && !typing && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      abortSpeech(); // or the app's own "type the answer instead" is recorded
                      noAnswerCountRef.current = 0;
                      setTypeFallback(false);
                      void startCapture();
                    }}
                    className="mt-3 cursor-pointer border-0 bg-transparent p-0 text-sm text-muted underline"
                  >
                    Try speaking again
                  </button>
                )}
              </>
            )}
          </div>

          {/* The listening circle, which becomes the medal */}
          {box.w > 0 && (
            <div
              ref={orbRef}
              className={`pointer-events-none absolute transition-all ${MOVE} ${phase === 'editing' ? 'opacity-0' : ''}`}
              style={{ left: orb.cx - orb.s / 2, top: orb.cy - orb.s / 2, width: orb.s, height: orb.s }}
              role={isListening || phase === 'asking' ? 'img' : undefined}
              aria-label={
                isListening ? (muted ? `Muted. ${tapWord()} to carry on.` : `Listening. ${tapWord()} to mute.`)
                : phase === 'asking' ? (muted ? `Muted. ${tapWord()} to unmute.` : `Reading the question. ${tapWord()} to mute.`)
                : undefined
              }
            >
              <div
                className={`absolute inset-0 rounded-full transition-opacity ${
                  phase === 'result' && !applied.handsFree ? 'opacity-0' : ''
                }`}
                style={{
                  background: `conic-gradient(${grey ? '#a3a3a3' : '#3d5a80'} 0 ${ring * 100}%, #e4e1da ${ring * 100}% 100%)`,
                }}
              >
                <div className={`absolute rounded-full bg-page transition-all ${MOVE}`} style={{ inset: orb.rw }} />
              </div>
              <div
                className={`absolute flex items-center justify-center rounded-full transition-all ${MOVE} ${
                  phase === 'result' ? 'opacity-0' : ''
                } ${grey ? 'bg-[#e4e1da]' : 'bg-accent-soft'} ${phase === 'transcribing' ? 'animate-pulse motion-reduce:animate-none' : ''}`}
                style={{ inset: orb.gap }}
              >
                {muted && (isListening || phase === 'asking') ? (
                  <MicOff size={44} {...ICON} className="text-muted" />
                ) : (
                  <div className="flex h-11 items-center gap-1">
                    {BARS.map((i) => {
                      const weight = 1 - Math.abs(i - 3) / 5;
                      const loud = isListening ? Math.min(1, micLevel * 8) : 0;
                      return (
                        <span
                          key={i}
                          className="w-1 rounded-sm bg-accent transition-[height] duration-100 ease-out"
                          style={{ height: 6 + loud * 38 * weight * (0.6 + 0.4 * Math.random()) }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
              {level && (
                <div
                  ref={medalRef}
                  className={`medal-${level} absolute rounded-full transition-all ${MOVE} ${
                    phase === 'result' ? (paused ? 'opacity-30' : 'opacity-100') : 'opacity-0'
                  }`}
                  style={{ inset: orb.gap }}
                />
              )}
              {/* Sparks and ripples are added here by the animations above. */}
              <div ref={burstRef} className="absolute inset-0" aria-hidden />
              {phase === 'result' && paused && !applied.handsFree && (
                <div className="absolute inset-0 flex items-center justify-center" role="img" aria-label="Muted">
                  <MicOff size={44} {...ICON} className="text-accent" />
                </div>
              )}
              {phase === 'result' && paused && applied.handsFree && (
                <div className="absolute inset-0 flex items-center justify-center" style={{ gap: orb.s * 0.07 }} role="img" aria-label="Paused">
                  <i className="rounded-sm bg-accent" style={{ width: orb.s * 0.075, height: orb.s * 0.26 }} />
                  <i className="rounded-sm bg-accent" style={{ width: orb.s * 0.075, height: orb.s * 0.26 }} />
                </div>
              )}
            </div>
          )}

          {/* Grade under the medal, then beside it */}
          {phase === 'result' && level && (
            <>
              <div
                ref={gradeRef}
                className={`pointer-events-none absolute inset-x-0 text-center transition-opacity duration-300 ${
                  resultView === 'mid' ? 'opacity-100 delay-300' : 'opacity-0'
                }`}
                style={{ top: orbs.mid.cy + 75 + 22 }}
              >
                <div className={`text-[44px] font-bold leading-none tracking-[-0.5px] ${MARK_STYLE[level].text}`}>{label}</div>
                <div className="mt-2 text-lg text-muted">{blurb}</div>
              </div>
              <div
                className={`pointer-events-none absolute left-[110px] transition-opacity duration-300 ${
                  resultView === 'compact' ? 'opacity-100 delay-300' : 'opacity-0'
                }`}
                style={{ top: orbs.compact.cy - 26 }}
              >
                <div className={`text-[30px] font-bold leading-none tracking-[-0.3px] ${MARK_STYLE[level].text}`}>{label}</div>
                <div className="mt-1.5 text-[15px] text-muted">{blurb}</div>
              </div>
              {resultView === 'compact' && result && (
                <div
                  className="absolute inset-x-[26px] bottom-0 animate-rise overflow-y-auto pb-4 motion-reduce:animate-none"
                  style={{ top: orbs.compact.cy + 34 + 22 }}
                >
                  {applied.feedbackLevel === 'full' && level !== 'gold' && (
                    <p className="mb-4 rounded-r-xl border-l-[3px] border-accent bg-accent-soft p-3 text-[15px] leading-normal text-[#444]">
                      {result.feedback}
                    </p>
                  )}
                  <WordChips diffs={result.diffs} className="text-base leading-[1.85]" />
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom controls; on a phone the keyboard takes their place while typing */}
        {(!typing || hasMouse()) && (
          <div ref={dockRef} className="relative z-[5] flex flex-none items-start justify-around px-[18px] pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-5 lg:px-20 before:absolute before:inset-y-0 before:-left-[100vw] before:-right-[100vw] before:-z-10 before:border-t before:border-line before:bg-card">
            <DockButton label="End session" onClick={() => endSession()}>
              <X size={22} {...ICON} />
            </DockButton>
            {phase !== 'result' && applied.answerStyle !== 'type' && (
              // Clears what was heard, reads the question again and listens again. Nothing to clear when answers are typed.
              <DockButton label="Restart" onClick={(e) => { spin(e, [{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], 650); repeatQuestion(); }} disabled={phase === 'transcribing' || phase === 'off'}>
                <RotateCcw size={21} {...ICON} />
              </DockButton>
            )}
            <DockButton
              label={phase === 'result' ? 'Next' : 'Submit'}
              onClick={primary}
              primary
              disabled={!(isListening || phase === 'result' || (phase === 'editing' && draft.trim()))}
            >
              {phase === 'result' ? <ArrowRight size={28} {...ICON} /> : <Check size={30} {...ICON} />}
            </DockButton>
            {phase !== 'result' && (
              <DockButton label="Skip" onClick={(e) => { spin(e, [{ transform: 'none' }, { transform: 'translateX(8px)', offset: 0.4 }, { transform: 'none' }], 380); skipQuestion(); }} disabled={phase === 'transcribing' || phase === 'off'}>
                <ChevronsRight size={24} {...ICON} />
              </DockButton>
            )}
          </div>
        )}

        {intro && (
          <div className="pointer-events-none absolute inset-0 z-[6] flex flex-col items-center justify-center" aria-hidden>
            <div ref={nameRef} className="origin-left text-[40px] font-semibold tracking-[-0.3px] text-ink opacity-0">
              {title}
            </div>
            <div ref={subRef} className="mt-1.5 text-[15px] text-muted opacity-0">
              {questionRange(questions)}
            </div>
            <svg ref={loaderRef} viewBox="0 0 64 64" className="mt-[34px] h-16 w-16 -rotate-90 opacity-0">
              <circle cx="32" cy="32" r="28" fill="none" stroke="#e4e1da" strokeWidth="4" />
              <circle
                ref={loaderFillRef}
                cx="32"
                cy="32"
                r="28"
                fill="none"
                stroke="#3d5a80"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="176"
                strokeDashoffset="176"
              />
            </svg>
          </div>
        )}
        {intro && <div ref={dotRef} className="pointer-events-none fixed z-[7] rounded-full opacity-0" aria-hidden />}
        {intro && <div ref={ringRef} className="pointer-events-none fixed z-[7] rounded-full opacity-0" aria-hidden />}

        {/* Against the whole screen, so on a wide one it sits in the middle, not in the middle of the session's column. */}
        <div className={`fixed inset-0 z-30 ${sheetOpen ? '' : 'pointer-events-none'}`}>
          <SettingsSheet open={sheetOpen} onClose={closeSheet} />
        </div>
      </div>
    </div>
  );
}

/** "Questions 1–12" for an unbroken run (in any order), otherwise how many there are. */
function questionRange(questions: CatechismQuestion[]): string {
  const ids = questions.map((q) => q.id).sort((a, b) => a - b);
  if (ids.length === 1) return `Question ${ids[0]}`;
  const run = ids.every((id, i) => id === ids[0] + i);
  return run ? `Questions ${ids[0]}–${ids[ids.length - 1]}` : `${ids.length} questions`;
}
