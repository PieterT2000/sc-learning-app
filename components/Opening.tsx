'use client';

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Check, ChevronsRight, RotateCcw } from 'lucide-react';
import { extensionForMimeType, getSupportedMimeType, labelAudio } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG as CFG, listenTimings } from '@/lib/handsFreeConfig';
import { hasMouse } from '@/lib/hasMouse';
import { LEVEL_BLURBS, LEVEL_LABELS, type Level } from '@/lib/levels';
import { getAllQuestions, loadProgress, loadSettings, recordAnswer, type ProgressState } from '@/lib/progressStore';
import type { Grade } from '@/lib/scoring';
import { joinSync } from '@/lib/sync';
import { saveTips } from '@/lib/tips';
import { transcribeAudio, TranscribeError } from '@/lib/transcribeAudio';
import { abortSpeech, prefetchSpeech, primeVoices, speak } from '@/lib/tts';
import { startVoiceActivityMonitor, type VoiceActivityHandle } from '@/lib/voiceActivity';
import { createGlass, TOTAL, type Glass, type GlassView } from '@/lib/windowGlass';
import { DockButton } from './DockButton';
import { Sheet } from './SettingsSheet';

const PrivacyPolicy = dynamic(() => import('./PrivacyPolicy').then((m) => m.PrivacyPolicy));

/**
 * What a new user sees first (design/first-experience/play.html): the first question over a close view of
 * the window at night, read aloud. They say or type the answer, their pane lights up in the grade they got, and the view
 * pulls back to the whole window, which glides into its place on Home. With no grade, or after Skip, the view
 * just pulls back. Someone with a window on another device enters its sync code instead.
 *
 * One canvas is behind all of it, drawn live (GlassView in lib/windowGlass.ts).
 */

const FIRST = getAllQuestions()[0];
const NO_SOUND_BYTES = 1000;
/** Between one word of the question coming in and the next: about the pace it is read at. */
const WORD_MS = 230;
/** From one pane to the whole window. */
const PULL_MS = 1500;

type Step = 'checking' | 'mic' | 'choose' | 'answer' | 'code' | 'moving' | 'grade' | 'yours';

const LIGHT: Record<Level, string> = { gold: '#ffdf80', silver: '#e6eef6', bronze: '#ffc79a', none: '#f6f1e4' };
const smooth = (p: number) => p * p * (3 - 2 * p);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const micPermission = async () => (await navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => p.state, () => null)) ?? 'prompt';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Words that come in one after another. */
const words = (text: string, gap: number) =>
  text.split(' ').map((w, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="inline-block motion-safe:animate-come" style={{ animationDelay: `${i * gap}ms` }}>
        {w}
      </span>
    </Fragment>
  ));

const plain = 'cursor-pointer border-0 bg-transparent px-3 py-3 text-[21px] font-medium text-inherit';
const small = 'mx-auto cursor-pointer border-0 bg-transparent px-3 py-2 text-[15px] text-inherit';

/** Where the window is drawn: its width and centre, in pixels, and how close the view is to question 1's pane (0) or the whole of it (1). */
interface Place {
  size: number;
  x: number;
  y: number;
  whole: number;
}

export function Opening({
  onHome,
  onDone,
}: {
  /** Home may be drawn underneath, without its window: this one is about to land on it. */
  onHome: () => void;
  /** The window has landed: Home takes over. */
  onDone: (how: 'answered' | 'synced') => void;
}) {
  const [step, setStep] = useState<Step>('checking');
  const [hidden, setHidden] = useState(true); // "Have a go": the answer isn't shown
  const [typing, setTyping] = useState(false);
  const [canSpeak, setCanSpeak] = useState(true);
  const [told, setTold] = useState(false); // they have seen where their voice goes
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); // the answer is being checked
  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const [ring, setRing] = useState(0);
  const [grade, setGrade] = useState<Level>('gold');
  const [policy, setPolicy] = useState(false);
  const [code, setCode] = useState('');
  const [leaving, setLeaving] = useState(false); // Home is showing underneath
  const [noGlass, setNoGlass] = useState(false);

  const alive = useRef(true);
  const speakRef = useRef(true);
  const ended = useRef(false); // answered or skipped: the view is pulling back
  const onTap = useRef<(() => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const changing = useRef(false); // on the way to the next words
  /** The question being read because of the tap that chose how to answer it: the microphone waits for it. */
  const reading = useRef<Promise<void> | null>(null);

  // --- the window --------------------------------------------------------------
  const glass = useRef<Glass | null>(null);
  const scene = useRef({
    pulled: 0,
    /** Set once it is on its way to Home. */
    place: null as Place | null,
    night: 1,
    glow: 0,
    before: loadProgress(), // nothing answered yet
    after: null as ProgressState | null,
    lit: 0,
    moving: false,
  });

  /** Close up at 0, the whole window at 1, with room under it for a few words. */
  const placeAt = (p: number, w: number, h: number): Place => {
    const near = h / 0.18;
    const far = Math.min(w * 0.85, h * 0.46);
    const size = near * (far / near) ** p; // grows by the same share each moment, so it feels even
    const whole = (1 / size - 1 / near) / (1 / far - 1 / near);
    return { size, x: w / 2, y: h * mix(0.5, 0.385, whole), whole };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return; // no WebGL: plain dark blue behind the words
    const g = createGlass(canvas);
    if (!g) return setNoGlass(true);
    glass.current = g;
    const calm = reduced();
    let raf = 0, last = 0, drawn: ProgressState | null = null;
    const show = (p: ProgressState) => {
      if (drawn !== p) g.set((drawn = p));
    };
    const paint = (now: number) => {
      const s = scene.current;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const { size, x, y, whole } = s.place ?? placeAt(s.pulled, w, h);
      const a = (Math.PI / TOTAL) * (1 - whole); // pane 1 stands upright close up
      const view: GlassView = {
        at: [0.776 * Math.sin(Math.PI / TOTAL) * (1 - whole), 0.776 * Math.cos(Math.PI / TOTAL) * (1 - whole)],
        fits: [w / size, h / size],
        to: [(x / w) * 2 - 1, 1 - (y / h) * 2],
        turn: a,
        night: s.night,
        glow: s.glow,
      };
      const t = calm ? 0 : now / 1000;
      if (s.after && s.lit > 0 && s.lit < 1) {
        show(s.before);
        g.draw(t, [0, 0], 1, view);
        show(s.after);
        g.draw(t, [0, 0], 1, { ...view, over: s.lit });
      } else {
        show(s.after && s.lit >= 1 ? s.after : s.before);
        g.draw(t, [0, 0], 1, view);
      }
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!scene.current.moving && now - last < 33) return;
      last = now;
      paint(now);
    };
    const fit = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      // ponytail: at most 900,000 pixels, so a phone can keep up with a whole screen of glass; raise it if it looks soft.
      const scale = Math.min(2, devicePixelRatio || 1, Math.sqrt(900_000 / (w * h)));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      paint(performance.now());
    };
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    fit();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      // Unless React is only running this effect twice, as it does in development.
      setTimeout(() => !alive.current && canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext(), 200);
      glass.current = null;
    };
  }, [noGlass]);

  /** Calls `to` with 0 to 1 over `ms`. */
  const animate = (ms: number, to: (p: number) => void) =>
    new Promise<void>((done) => {
      const s = scene.current;
      if (reduced()) {
        to(1);
        return done();
      }
      s.moving = true;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, Math.max(0, (now - start) / ms));
        to(p);
        if (p < 1 && alive.current) return requestAnimationFrame(tick);
        s.moving = false;
        done();
      };
      requestAnimationFrame(tick);
    });

  // --- moving between steps ------------------------------------------------------
  /** The words leave. The question stays where it is unless `all`. */
  const clear = async (all = false) => {
    const parts = [...(root.current?.querySelectorAll(all ? '[data-part], [data-question]' : '[data-part]') ?? [])];
    if (!reduced())
      await Promise.all(parts.map((el) => el.animate([{}, { opacity: 0, transform: 'translateY(-10px)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' }).finished));
  };
  /** The words leave, then `change` brings the next ones. */
  const swap = async (change: () => void, all = false) => {
    changing.current = true;
    await clear(all);
    changing.current = false;
    if (alive.current && !ended.current) change();
  };
  const tapOr = (ms: number) => Promise.race([wait(ms), new Promise<void>((ok) => (onTap.current = ok))]).then(() => void (onTap.current = null));

  // --- the microphone ------------------------------------------------------------
  const mic = useRef<{ turn: number; stream?: MediaStream; recorder?: MediaRecorder; ears?: VoiceActivityHandle; chunks: Blob[]; since: number }>({ turn: 0, chunks: [], since: 0 });

  /** Kept open from the first screen on, in a browser that would otherwise ask again each time. */
  const held = useRef<MediaStream | null>(null);
  const letGo = useCallback(() => {
    held.current?.getTracks().forEach((t) => t.stop());
    held.current = null;
  }, []);

  const hush = useCallback(() => {
    const m = mic.current;
    m.turn++;
    m.ears?.stop();
    if (m.recorder && m.recorder.state !== 'inactive') {
      m.recorder.onstop = null;
      m.recorder.stop();
    }
    if (m.stream !== held.current) m.stream?.getTracks().forEach((t) => t.stop());
    m.ears = m.recorder = m.stream = undefined;
    setRecording(false);
    setLevel(0);
    setRing(0);
  }, []);

  const typeInstead = () => {
    speakRef.current = false;
    setCanSpeak(false);
    setTyping(true);
  };

  const listen = useCallback(async () => {
    hush();
    const m = mic.current;
    const turn = m.turn;
    const stream = held.current ?? (await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null));
    if (turn !== m.turn || !alive.current) return stream !== held.current ? stream?.getTracks().forEach((t) => t.stop()) : undefined;
    if (!stream) return typeInstead();
    const mimeType = getSupportedMimeType();
    const recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: CFG.audioBitsPerSecond });
    Object.assign(m, { stream, recorder, chunks: [], since: performance.now() });
    recorder.ondataavailable = (e) => e.data.size && m.chunks.push(e.data);
    recorder.start();
    setRecording(true);
    // As in a session: a long enough quiet after they have spoken submits the answer.
    const { trailingSilenceMs } = listenTimings(loadSettings().listenWait);
    let spoke = false, quiet = 0;
    m.ears = startVoiceActivityMonitor(stream, (rms) => {
      if (turn !== m.turn) return;
      setLevel(rms);
      const now = performance.now();
      if (rms > CFG.speechRmsThreshold) {
        spoke = true;
        quiet = 0;
        setRing(0);
      } else if (spoke && trailingSilenceMs) {
        quiet ||= now;
        setRing(Math.min(1, (now - quiet) / trailingSilenceMs));
        if (now - quiet > trailingSilenceMs) void sendRef.current();
      }
      if (now - m.since > CFG.maxRecordingMs) void listen(); // nothing that long is an answer: start afresh
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hush]);

  // The microphone is open exactly while its circle is on show.
  const listening = step === 'answer' && !typing && !busy && !policy;
  useEffect(() => {
    if (!listening) return;
    let here = true;
    void Promise.resolve(reading.current).then(() => {
      if (here) void listen();
    });
    const onHide = () => (document.hidden ? hush() : void listen());
    document.addEventListener('visibilitychange', onHide);
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', onHide);
      hush();
    };
  }, [listening, listen, hush]);

  const send = async () => {
    const m = mic.current;
    const { recorder, chunks } = m;
    if (!recorder || recorder.state === 'inactive') return;
    const stopped = new Promise((ok) => (recorder.onstop = ok));
    recorder.stop();
    await stopped;
    const recorded = new Blob(chunks, { type: chunks[0]?.type || recorder.mimeType });
    setBusy(true); // closes the microphone
    ripple();
    let heard = '';
    try {
      const blob = await labelAudio(recorded);
      if (blob.size >= NO_SOUND_BYTES) heard = await transcribeAudio(blob, `answer.${extensionForMimeType(blob.type)}`, FIRST.id);
    } catch (err) {
      console.error(err);
      // A recording it can't use is only a miss; anything else means there is no speech-to-text for now.
      if (!(err instanceof TranscribeError && err.status === 400)) {
        await swap(typeInstead);
        return setBusy(false);
      }
    }
    if (!alive.current || ended.current) return;
    if (!heard.trim()) {
      setNote('We didn’t hear anything. Try again.');
      return setBusy(false);
    }
    await mark(heard);
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  // The circle draws a breath and ripples while the answer is marked, as in a session.
  const ripple = () => {
    const el = orb.current;
    if (!el || reduced()) return;
    el.animate([{}, { transform: 'scale(.93)', offset: 0.35 }, {}], 420);
    [0, 180].forEach((delay) => {
      const wave = document.createElement('span');
      wave.className = 'absolute inset-0 rounded-full border-[3px] border-[#cfe0f5]';
      el.append(wave);
      void wave.animate([{ opacity: 0.7 }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 800, delay, easing: 'ease-out', fill: 'both' }).finished.then(() => wave.remove());
    });
  };

  // --- the answer, and the grade -------------------------------------------------
  const mark = async (text: string) => {
    const { gradeAnswer } = await import('@/lib/scoring');
    const result = gradeAnswer(FIRST, text);
    if (!alive.current || ended.current) return;
    setNote('');
    await finish(result);
  };

  /** To the whole window and on to Home, lighting their pane if they have a grade. Without `result`, they skipped. */
  const finish = async (result?: Grade) => {
    if (ended.current) return;
    ended.current = true;
    letGo();
    const s = scene.current;
    if (result) recordAnswer(FIRST.id, result.level, result.diffs);
    saveTips({ tour: 'due' }); // at once, so a reload from here still shows them round
    await clear(true);
    setStep('moving');
    setBusy(false);
    // Daylight comes up on the clear glass. The pane flashes, and its colour comes up from the brightest moment.
    await animate(600, (p) => (s.night = 1 - smooth(p)));
    if (!result || result.level === 'none') {
      s.before = loadProgress();
      await animate(PULL_MS, (p) => (s.pulled = smooth(p)));
      return land('answered');
    }
    s.after = loadProgress();
    setGrade(result.level);
    setStep('grade');
    await animate(900, (p) => {
      s.lit = smooth(Math.min(1, Math.max(0, (p - 0.25) / 0.55)));
      s.glow = smooth(p < 0.4 ? p / 0.4 : (1 - p) / 0.6);
    });
    await tapOr(1600);
    await clear();
    setStep('moving');
    await animate(PULL_MS, (p) => (s.pulled = smooth(p)));
    if (!alive.current) return;
    setStep('yours');
    await new Promise<void>((ok) => (onTap.current = ok));
    onTap.current = null;
    await clear();
    setStep('moving');
    await land('answered');
  };

  /** The whole window glides into its place on Home, and the rest of Home comes in round it. */
  const land = async (how: 'answered' | 'synced') => {
    if (!alive.current) return;
    setLeaving(true);
    onHome();
    const canvas = canvasRef.current;
    // Home needs a moment to be drawn before its window has a place.
    let to: DOMRect | undefined;
    for (let i = 0; i < 40 && !to?.width; i++) {
      await wait(50);
      to = document.querySelector('[data-tip="window"]')?.getBoundingClientRect();
    }
    if (canvas && to?.width) {
      const from = placeAt(1, canvas.clientWidth, canvas.clientHeight);
      const [x, y, size] = [to.left + to.width / 2, to.top + to.height / 2, to.width];
      await animate(550, (p) => {
        const k = smooth(p);
        scene.current.place = { size: mix(from.size, size, k), x: mix(from.x, x, k), y: mix(from.y, y, k), whole: 1 };
      });
    }
    if (alive.current) onDone(how);
  };

  // --- someone with a window already -----------------------------------------------
  const useCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setNote('');
    const wrong = await joinSync(code);
    if (!alive.current) return;
    setBusy(false);
    if (wrong) return setNote(wrong);
    const s = scene.current;
    const all = loadProgress();
    await swap(() => setStep('moving'));
    await animate(PULL_MS, (p) => {
      s.pulled = smooth(p);
      s.night = 1 - smooth(p);
    });
    // Their panes light up one after another.
    const ids = Object.keys(all.questions).map(Number).sort((a, b) => a - b);
    let shown = -1;
    await animate(Math.min(1400, 200 + ids.length * 40), (p) => {
      const n = Math.round(p * ids.length);
      if (n === shown) return;
      shown = n;
      s.before = { ...all, questions: Object.fromEntries(ids.slice(0, n).map((id) => [id, all.questions[id]])) };
    });
    await wait(400);
    await land('synced');
  };

  // --- the first screen --------------------------------------------------------------
  // The microphone is asked for first, unless the browser has already been told yes or no.
  useEffect(() => {
    alive.current = true;
    void import('@/lib/scoring'); // ready by the time they have answered
    prefetchSpeech(FIRST.question);
    void (async () => {
      const permission = await micPermission();
      if (!alive.current) return;
      // Only when the browser is sure it is offline: asking the server would keep them waiting, and a recording that can't be sent offers typing anyway.
      const cannot = !navigator.onLine || !navigator.mediaDevices;
      if (cannot || permission === 'denied') typeInstead();
      setStep(cannot || permission !== 'prompt' ? 'choose' : 'mic');
    })();
    return () => {
      alive.current = false;
      hush();
      letGo();
    };
  }, [hush, letGo]);

  const allow = async () => {
    if (changing.current) return;
    changing.current = true;
    primeVoices(); // from this tap, so the question can be read aloud
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    // Allowed for this once only: this one is kept, or the browser would ask again before they answer. Not on an iPhone, which
    // asks once a page, and where a microphone left open while the question is read records silence.
    if (stream && (await micPermission()) !== 'granted' && !('ongesturestart' in window)) held.current = stream;
    else stream?.getTracks().forEach((t) => t.stop());
    setTold(true);
    await swap(() => {
      if (!stream) typeInstead(); // nothing is said about it: they type
      setStep('choose');
    }, true);
  };

  const answer = (hide: boolean) => {
    if (!reading.current) abortSpeech(); // they have read it themselves, and the microphone is about to open
    void swap(() => {
      setHidden(hide);
      setDraft('');
      setNote('');
      setTyping(!speakRef.current);
      setStep('answer');
    });
  };

  // Dark blue over the glass while there are words to read; gone by daylight.
  const dark = !['moving', 'grade', 'yours'].includes(step);
  const asking = step === 'choose' || step === 'answer';

  // The question is read aloud as it comes in. A browser makes no sound before the first tap, so if there hasn't been one, that tap starts it.
  useEffect(() => {
    if (!asking) return;
    const onFirstTap = () => {
      primeVoices();
      reading.current = speak(FIRST.question).finally(() => (reading.current = null));
    };
    if (navigator.userActivation?.hasBeenActive ?? true) void speak(FIRST.question);
    else window.addEventListener('click', onFirstTap, { capture: true, once: true });
    return () => {
      window.removeEventListener('click', onFirstTap, true);
      abortSpeech();
    };
  }, [asking]);

  useLayoutEffect(() => {
    if (typing && step === 'answer' && hasMouse()) root.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [typing, step]);

  // A tap anywhere moves on: on the first screen as its button does, and from the question as "Have a go" does.
  const onTapAnywhere = (e: React.MouseEvent) => {
    onTap.current?.();
    if (changing.current || (e.target as Element).closest('button')) return;
    if (step === 'mic') void allow();
    else if (step === 'choose') answer(true);
  };

  const voiceNote = (
    <p className="mt-3 text-center text-[13px] leading-snug text-[#cfe0f5]">
      Your voice is sent to Cloudflare to be turned into text.{' '}
      <button onClick={() => setPolicy(true)} className="cursor-pointer border-0 bg-transparent p-0 text-inherit underline underline-offset-2">
        Privacy policy
      </button>
    </p>
  );

  const part = (key: string, children: ReactNode) => (
    <div key={key} data-part className={`flex flex-1 flex-col motion-safe:animate-come`}>
      {children}
    </div>
  );

  return (
    <div
      ref={root}
      data-opening={step}
      onClick={onTapAnywhere}
      className={`fixed inset-0 z-50 overflow-hidden ${leaving ? 'pointer-events-none' : 'bg-page'}`}
    >
      {noGlass ? !leaving && <div className={`absolute inset-0 transition-colors duration-500 ${dark ? 'bg-[#1c2e4a]' : 'bg-page'}`} /> : <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />}
      <div className={`absolute inset-0 bg-[rgba(28,46,74,.5)] transition-opacity duration-500 ${dark ? '' : 'opacity-0'}`} aria-hidden />

      <div
        className={`relative mx-auto flex h-full max-w-[420px] flex-col overflow-y-auto overscroll-contain px-[26px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(2.75rem+env(safe-area-inset-top))] [scrollbar-width:none] lg:max-w-[620px] ${
          step === 'yours' ? 'text-ink' : 'text-[#f6f1e4]'
        }`}
      >
        {step === 'mic' &&
          part(
            'mic',
            <>
              <h1 className="text-[44px] font-semibold leading-[1.18] lg:text-[56px]">{words('Learn the catechism by saying it out loud.', 110)}</h1>
              <div className="flex-1" />
              <button onClick={() => void allow()} className={`${plain} mx-auto`}>
                Allow microphone
              </button>
              {voiceNote}
            </>
          )}

        {asking && (
          <h1 key="q" data-question className="text-[44px] font-semibold leading-[1.18] lg:text-[56px]">
            {words(FIRST.question, WORD_MS)}
          </h1>
        )}

        {step === 'choose' &&
          part(
            'choose',
            <>
              <div className="min-h-8 flex-1" />
              <div className="flex flex-col items-center gap-2">
                <button onClick={() => answer(true)} className={plain}>
                  Have a go
                </button>
                <button onClick={() => answer(false)} className={plain}>
                  I don&rsquo;t know
                </button>
                <button onClick={() => void swap(() => setStep('code'), true)} className={plain}>
                  I already have a window
                </button>
              </div>
            </>
          )}

        {step === 'answer' &&
          part(
            `answer-${hidden}-${typing}`,
            <>
              {!hidden && <p className="mt-5 text-[22px] leading-[1.45]">{FIRST.answer}</p>}
              <p className="mt-4 text-[15px] leading-snug text-[#cfe0f5]">People have learned this answer by heart for over 370 years.</p>
              <div className="min-h-5 flex-1" />
              <p role="status" className="text-center text-[15px] text-[#cfe0f5]">{note}</p>
              {!hidden && <p className="mb-3.5 mt-2 text-center text-[21px] font-semibold">{typing ? 'Type the answer' : 'Read the answer'}</p>}
              {typing ? (
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.shiftKey || !draft.trim()) return;
                    e.preventDefault();
                    void mark(draft);
                  }}
                  aria-label="Your answer"
                  className="mt-1 h-[118px] w-full flex-none resize-none rounded-2xl border-[1.5px] border-line bg-white px-4 py-3 text-[17px] leading-[1.6] text-ink"
                />
              ) : (
                <div
                  ref={orb}
                  role="img"
                  aria-label={busy ? 'Checking your answer' : 'Listening'}
                  className="relative mx-auto h-[150px] w-[150px] flex-none [@media(max-height:700px)]:h-[112px] [@media(max-height:700px)]:w-[112px]"
                >
                  <div
                    className="absolute inset-0 rounded-full"
                    style={{ background: `conic-gradient(#fff ${ring * 100}%, rgba(207,224,245,.45) ${ring * 100}%)`, mask: 'radial-gradient(closest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))' }}
                  />
                  <div className={`absolute inset-4 flex items-center justify-center gap-1 rounded-full bg-accent-soft ${busy ? 'motion-safe:animate-pulse' : ''}`}>
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                      <span
                        key={i}
                        className="w-1 rounded-sm bg-accent transition-[height] duration-100"
                        style={{ height: 6 + Math.min(1, level * 8) * 38 * (1 - Math.abs(i - 3) / 5) * (0.6 + 0.4 * Math.random()) }}
                      />
                    ))}
                  </div>
                </div>
              )}
              {/* A session's own buttons, floating over the glass. */}
              <div className="mt-7 grid flex-none grid-cols-[70px_auto_70px] items-start justify-center gap-x-7 [&_button]:text-[#f6f1e4]">
                {typing ? (
                  <span />
                ) : (
                  <DockButton label="Restart" disabled={busy} onClick={() => { setNote(''); abortSpeech(); void listen(); }}>
                    <RotateCcw size={21} strokeWidth={2.25} aria-hidden />
                  </DockButton>
                )}
                <DockButton label="Submit" primary disabled={busy || (typing ? !draft.trim() : !recording)} onClick={() => void (typing ? mark(draft) : send())}>
                  <Check size={30} strokeWidth={2.25} aria-hidden />
                </DockButton>
                <DockButton label="Skip" onClick={() => void finish()}>
                  <ChevronsRight size={24} strokeWidth={2.25} aria-hidden />
                </DockButton>
              </div>
              {canSpeak && (
                <button disabled={busy} onClick={() => void swap(() => { setNote(''); setTyping(!typing); })} className={`${small} mt-3`}>
                  {typing ? 'Use my voice' : 'Type answer'}
                </button>
              )}
              {canSpeak && !told && !typing && voiceNote}
            </>
          )}

        {step === 'code' &&
          part(
            'code',
            <>
              <div className="flex-1" />
              <form onSubmit={(e) => void useCode(e)} className="flex flex-col items-center">
                <label htmlFor="opening-code" className="text-[21px] font-semibold">
                  Enter sync code
                </label>
                <input
                  id="opening-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mt-3 h-[52px] w-full rounded-[14px] border-[1.5px] border-line bg-white px-3 text-center font-mono text-[17px] uppercase text-ink placeholder:text-muted/60"
                />
                <button disabled={busy || !code.trim()} className={`${plain} mt-2 disabled:opacity-50`}>
                  Use this code
                </button>
                <p role="status" className="text-center text-[15px]">{busy ? 'Syncing…' : note}</p>
              </form>
              <p className="mt-4 text-center text-[15px] text-[#cfe0f5]">Find your code in Settings &gt; Sync across devices</p>
              <div className="flex-1" />
              <p className="text-center text-[15px] text-[#cfe0f5]">Don&rsquo;t have a code?</p>
              <button onClick={() => void swap(() => { setNote(''); setStep('choose'); })} className={`${plain} mx-auto`}>
                Start a new window
              </button>
            </>
          )}

        {step === 'yours' &&
          part(
            'yours',
            <>
              {/* Under the window, which ends at 38.5% + 23% of the screen (placeAt). */}
              <div className="flex-none" style={{ height: 'calc(min(85vw, 46dvh) / 2 + 38.5dvh - 1rem)' }} />
              <h1 className="text-center text-[25px] font-semibold">That one is yours.</h1>
              <p className="mt-2 text-center text-base">107 questions. 107 panes. 106 to go.</p>
              <div className="flex-1" />
              <button className={`${plain} mx-auto`}>Carry on</button>
            </>
          )}
      </div>

      {step === 'grade' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0">
          <div
            data-part
            role="status"
            className="bg-gradient-to-b from-[rgba(20,34,56,0)] via-[rgba(20,34,56,.82)] via-50% to-[rgba(20,34,56,.92)] px-6 pb-[92px] pt-[150px] text-center text-[#f6f1e4] motion-safe:animate-come"
          >
            <div className="text-[50px] font-bold leading-none tracking-[-0.5px]" style={{ color: LIGHT[grade] }}>
              {LEVEL_LABELS[grade]}
            </div>
            <div className="mt-2.5 text-xl">{LEVEL_BLURBS[grade]}</div>
          </div>
        </div>
      )}

      <div className={`fixed inset-0 z-10 text-ink ${policy ? '' : 'pointer-events-none'}`} onClick={(e) => e.stopPropagation()}>
        <Sheet open={policy} onClose={() => setPolicy(false)} title="Privacy policy">
          <div className="-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]">{policy && <PrivacyPolicy />}</div>
        </Sheet>
      </div>
    </div>
  );
}
