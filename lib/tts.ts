/**
 * Text-to-speech for the hands-free loop.
 *
 * First choice: lines that never change (questions, answers, grades) are recordings shipped with the app
 * (lib/recordedSpeech.ts). Anything else is POSTed to `/api/tts`, which renders it with Google Cloud
 * Text-to-Speech in the same voice. Both are MP3s played through a single reused <audio> element.
 *
 * Fallback path: the browser's built-in `speechSynthesis`. Used automatically
 * whenever there is no recording and the server route is unconfigured or past its monthly allowance (HTTP 501), errors, or the audio
 * fails to play (e.g. an iOS autoplay block). Callers don't need to know which
 * path ran - `speak()` resolves when the utterance finishes either way, and
 * resolves silently if neither path can produce sound (the question is always
 * on screen too).
 */

import { isOffline } from './connection';
import { DEFAULT_RATE } from './googleVoice';
import { recordedPath } from './recordedSpeech';
import { commasAroundQuotes } from './speechPauses';

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

// --- Web Speech fallback ------------------------------------------------

let cachedVoice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang === 'en-GB') ??
    voices.find((v) => v.lang.startsWith('en')) ??
    voices[0]
  );
}

function speakWithWebSpeech(text: string, rate: number): Promise<void> {
  if (!isSpeechSynthesisSupported()) return Promise.resolve();

  return new Promise((resolve) => {
    // Clear any stuck or queued utterance first, but only if there is one: on iOS a cancel() straight before
    // speak() can drop the new utterance.
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(commasAroundQuotes(text));
    utterance.rate = rate;
    // ponytail: the browser voice can't change volume mid-sentence, so a mute applies from the next one.
    utterance.volume = speechMuted ? 0 : 1;
    const voice = cachedVoice ?? pickVoice();
    if (voice) utterance.voice = voice;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      resolve();
    };
    utterance.onend = finish;
    utterance.onerror = finish; // never let a TTS glitch hang the loop

    // Some engines (backgrounded tab, no audio device, a hung queue on Android/
    // iOS) accept the utterance but never fire onend/onerror. Estimate a
    // generous max duration and resolve anyway so the session keeps moving.
    const watchdog = setTimeout(finish, Math.min(20000, 1800 + text.length * 90));

    window.speechSynthesis.speak(utterance);
  });
}

// --- recorded lines, and the Google voice through the server ------------------------------------------------

// Once the route reports it's unconfigured or used up (501) there's no point asking again
// this session - go straight to the browser voice.
let serverTtsDisabled = false;

// One <audio> element, reused for every utterance. Reusing a single element
// that was first played from a user gesture keeps iOS Safari happy for the
// rest of the session (see primeVoices).
let sharedAudio: HTMLAudioElement | null = null;

// Set when iOS paused a clip partway (a call, Siri, the phone locked); it may then refuse play() until the next tap.
let interrupted = false;

// Muted speech still plays, with the same timing, just without sound.
let speechMuted = false;

/** Silences speech (or brings the sound back) without stopping or restarting it. */
export function setSpeechMuted(muted: boolean): void {
  speechMuted = muted;
  if (sharedAudio) sharedAudio.muted = muted;
}

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudio) sharedAudio = new Audio();
  return sharedAudio;
}

// Small LRU of rendered clips, keyed by rate + text. Phrases like the
// "I didn't catch that" retry line and repeated questions across sessions
// then cost nothing after the first render.
const audioCache = new Map<string, string>(); // key -> object URL
const AUDIO_CACHE_MAX = 40;

// How loud each clip is over time (0-1, per ENVELOPE_STEP seconds), keyed by its URL,
// so the narrator's circle can move with the voice. Measured from the clip itself, so
// playback never goes through Web Audio (a suspended AudioContext would silence it).
const envelopes = new Map<string, Float32Array>();
const ENVELOPE_STEP = 0.03;

async function measureLoudness(url: string, buf: ArrayBuffer): Promise<void> {
  try {
    const clip = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf);
    const data = clip.getChannelData(0);
    const step = Math.round(clip.sampleRate * ENVELOPE_STEP);
    const env = new Float32Array(Math.ceil(data.length / step));
    let max = 0;
    for (let i = 0; i < env.length; i++) {
      const end = Math.min(data.length, (i + 1) * step);
      let sum = 0;
      for (let j = i * step; j < end; j++) sum += data[j] * data[j];
      env[i] = Math.sqrt(sum / (end - i * step));
      max = Math.max(max, env[i]);
    }
    if (max) for (let i = 0; i < env.length; i++) env[i] /= max;
    envelopes.set(url, env);
  } catch {
    /* no envelope: speechLevel() wobbles instead */
  }
}

function cacheKey(text: string, rate: number): string {
  return `${rate.toFixed(2)}|${text}`;
}

// Clips still being fetched, so a speak() that arrives during a prefetch waits for it
// instead of fetching the same clip again.
const inflight = new Map<string, Promise<string | null>>();

function fetchAudioUrl(text: string, rate: number): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);

  const key = cacheKey(text, rate);
  const cached = audioCache.get(key);
  if (cached) {
    audioCache.delete(key);
    audioCache.set(key, cached); // bump to most-recently-used
    return Promise.resolve(cached);
  }

  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchClip(text, rate, key).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}

/** The line's recording, or null if it has none or it can't be fetched. Offline, the service worker has it. */
async function fetchRecording(text: string, rate: number): Promise<ArrayBuffer | null> {
  const path = recordedPath(text, rate);
  if (!path) return null;
  const res = await fetch(path).catch(() => null);
  return res?.ok ? res.arrayBuffer() : null;
}

async function renderLive(text: string, rate: number): Promise<ArrayBuffer | null> {
  if (serverTtsDisabled || isOffline()) return null; // the browser's voice at once, not after a request that can't work
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, rate }),
  });
  if (res.status === 501) serverTtsDisabled = true; // not configured or used up - stop trying
  return res.ok ? res.arrayBuffer() : null; // after any other error, the next call tries again
}

async function fetchClip(text: string, rate: number, key: string): Promise<string | null> {
  try {
    const buf = (await fetchRecording(text, rate)) ?? (await renderLive(text, rate));
    if (!buf?.byteLength) return null;

    const url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    audioCache.set(key, url);
    void measureLoudness(url, buf); // the Blob has its own copy, so decoding may detach buf
    if (audioCache.size > AUDIO_CACHE_MAX) {
      const oldest = audioCache.keys().next().value as string | undefined;
      if (oldest !== undefined) {
        const stale = audioCache.get(oldest);
        if (stale) {
          URL.revokeObjectURL(stale);
          envelopes.delete(stale);
        }
        audioCache.delete(oldest);
      }
    }
    return url;
  } catch {
    return null;
  }
}

// Bumped by abortSpeech(); an in-flight speak() whose generation is stale bails
// out instead of falling through to the Web Speech path.
let speakGeneration = 0;
// Resolver for the playUrl() promise currently in flight, so abortSpeech() can
// settle it (pausing an <audio> element fires neither `ended` nor `error`).
let currentPlaybackFinish: ((ok: boolean) => void) | null = null;

function playUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      currentPlaybackFinish = null;
      resolve(ok);
    };
    currentPlaybackFinish = finish;
    try {
      const audio = getSharedAudio();
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.onpause = null;
      audio.src = url;
      audio.muted = speechMuted;
      const p = audio.play();
      if (p && typeof p.then === 'function')
        p.then(() => {
          // iOS pauses the audio, firing neither `ended` nor `error`, when the phone locks, a call comes in or the
          // app is left; without this the session would wait for good. Set once playing, so a pause left over from
          // the previous clip can't end this one.
          audio.onpause = () => {
            if (!audio.ended) interrupted = true;
            finish(true);
          };
          if (Number.isFinite(audio.duration)) watchdog = setTimeout(() => finish(true), audio.duration * 1000 + 3000);
        }, () => finish(false));
    } catch {
      finish(false);
    }
  });
}

/**
 * A ~50ms silent WAV, built at call time. Playing this from the start-session
 * user gesture "unlocks" the shared <audio> element so later app-initiated
 * playback isn't blocked by iOS Safari's autoplay policy.
 */
function silentWavUrl(): string {
  const numSamples = 400; // 8kHz, 8-bit mono -> 0.05s
  const buf = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true); // sample rate
  view.setUint32(28, 8000, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  for (let i = 0; i < numSamples; i++) view.setUint8(44 + i, 128); // 8-bit silence
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `data:audio/wav;base64,${btoa(bin)}`;
}

function primeAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  // Already unlocked and playing a clip: leave it. Paused (between clips, or after a call, when iOS may refuse
  // play() again until the next tap): play the silence again from this tap.
  if (sharedAudio && !sharedAudio.paused) return;
  interrupted = false;
  try {
    const audio = sharedAudio ?? new Audio();
    audio.onended = audio.onerror = audio.onpause = null;
    audio.src = silentWavUrl();
    const p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    sharedAudio = audio;
  } catch {
    /* non-fatal - falls back to a fresh element / Web Speech */
  }
}

// --- public API ------------------------------------------------

/** From any tap in the session: unlocks audio again if iOS interrupted it. */
export function unlockAfterInterruption(): void {
  if (interrupted) primeAudioUnlock();
}

/**
 * Warm both TTS paths from a user-gesture handler (the "Start" button), once
 * per session:
 *  - unlocks the shared <audio> element for iOS autoplay, and
 *  - primes the Web Speech voice list (Chrome loads it asynchronously).
 *
 * Every later `speak()` call in the same flow is app-initiated rather than a
 * fresh gesture, which both paths tolerate as a continuation of the session.
 */
export function primeVoices(): void {
  primeAudioUnlock();
  if (!isSpeechSynthesisSupported()) return;
  // iOS keeps the browser voice silent unless its first speak() comes from a tap.
  if (!window.speechSynthesis.speaking) {
    const unlock = new SpeechSynthesisUtterance(' ');
    unlock.volume = 0;
    window.speechSynthesis.speak(unlock);
  }
  cachedVoice = pickVoice();
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = pickVoice();
  };
}

/**
 * Immediately stops whatever `speak()` is currently playing (both the Google
 * <audio> element and the Web Speech utterance) and makes the in-flight
 * `speak()` call resolve without falling back to another voice.
 */
export function abortSpeech(): void {
  speakGeneration++;
  try {
    if (sharedAudio) sharedAudio.onpause = null; // a pause asked for here is not an interruption
    sharedAudio?.pause();
  } catch {
    /* ignore */
  }
  currentPlaybackFinish?.(false);
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}

/**
 * How loud the narrator is right now, 0-1 (0 when nothing is being read). Follows the
 * clip's own loudness; the browser voice, which can't be measured, gets a steady wobble.
 */
export function speechLevel(): number {
  const audio = sharedAudio;
  const playing = !!audio && !audio.paused && !audio.ended;
  const env = playing ? envelopes.get(audio.src) : undefined;
  if (env) return env[Math.floor(audio!.currentTime / ENVELOPE_STEP)] ?? 0;
  if (playing || (isSpeechSynthesisSupported() && window.speechSynthesis.speaking)) {
    const t = performance.now();
    return 0.3 + 0.7 * Math.abs(Math.sin(t / 90) * Math.sin(t / 37));
  }
  return 0;
}

/**
 * Fetches a clip ahead of time so a later `speak()` of the same text and rate
 * starts at once.
 */
export function prefetchSpeech(text: string | undefined, opts: { rate?: number } = {}): void {
  const trimmed = text?.trim();
  if (trimmed) void fetchAudioUrl(trimmed, opts.rate ?? DEFAULT_RATE);
}

/**
 * Speaks text aloud, resolving once speech finishes. Tries the recording, then the Google
 * route, then the browser voice. Resolves immediately (without throwing) if
 * nothing can produce sound, or if abortSpeech() is called mid-utterance.
 */
export async function speak(text: string, opts: { rate?: number } = {}): Promise<void> {
  const rate = opts.rate ?? DEFAULT_RATE;
  const trimmed = text?.trim();
  if (!trimmed) return;
  const gen = ++speakGeneration;

  if (typeof window !== 'undefined') {
    const url = await fetchAudioUrl(trimmed, rate);
    if (gen !== speakGeneration) return; // aborted while fetching
    if (url) {
      const ok = await playUrl(url);
      if (gen !== speakGeneration) return; // aborted during playback
      if (ok) return;
      // playback failed -> fall through to the browser voice
    }
  }

  if (gen !== speakGeneration) return;
  return speakWithWebSpeech(trimmed, rate);
}
