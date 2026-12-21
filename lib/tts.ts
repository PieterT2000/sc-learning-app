/**
 * Text-to-speech for the hands-free loop.
 *
 * Primary path: POST the text to `/api/tts`, which renders it with Microsoft
 * Azure AI Speech (a smooth en-GB neural voice) and returns an MP3 we play
 * through a single reused <audio> element.
 *
 * Fallback path: the browser's built-in `speechSynthesis`. Used automatically
 * whenever the server route is unconfigured (HTTP 501), errors, or the audio
 * fails to play (e.g. an iOS autoplay block). Callers don't need to know which
 * path ran - `speak()` resolves when the utterance finishes either way, and
 * resolves silently if neither path can produce sound (the question is always
 * on screen too).
 */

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
    window.speechSynthesis.cancel(); // clear any stuck/queued utterance first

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

// --- Azure server path ------------------------------------------------

// Once the route reports it's unconfigured (501) there's no point asking again
// this session - go straight to the browser voice.
let serverTtsDisabled = false;

// One <audio> element, reused for every utterance. Reusing a single element
// that was first played from a user gesture keeps iOS Safari happy for the
// rest of the session (see primeVoices).
let sharedAudio: HTMLAudioElement | null = null;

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

function fetchServerAudioUrl(text: string, rate: number): Promise<string | null> {
  if (serverTtsDisabled || typeof window === 'undefined') return Promise.resolve(null);

  const key = cacheKey(text, rate);
  const cached = audioCache.get(key);
  if (cached) {
    audioCache.delete(key);
    audioCache.set(key, cached); // bump to most-recently-used
    return Promise.resolve(cached);
  }

  let pending = inflight.get(key);
  if (!pending) {
    pending = renderClip(text, rate, key).finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}

async function renderClip(text: string, rate: number, key: string): Promise<string | null> {
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, rate }),
    });

    if (res.status === 501) {
      serverTtsDisabled = true; // not configured - stop trying
      return null;
    }
    if (!res.ok) return null; // transient upstream error - retry next call

    const buf = await res.arrayBuffer();
    if (!buf.byteLength) return null;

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
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      currentPlaybackFinish = null;
      resolve(ok);
    };
    currentPlaybackFinish = finish;
    try {
      const audio = getSharedAudio();
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.src = url;
      audio.muted = speechMuted;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => finish(false));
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
  if (typeof window === 'undefined' || sharedAudio) return;
  try {
    const audio = new Audio();
    audio.src = silentWavUrl();
    const p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    sharedAudio = audio;
  } catch {
    /* non-fatal - falls back to a fresh element / Web Speech */
  }
}

// --- public API ------------------------------------------------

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
  cachedVoice = pickVoice();
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = pickVoice();
  };
}

/**
 * Immediately stops whatever `speak()` is currently playing (both the Azure
 * <audio> element and the Web Speech utterance) and makes the in-flight
 * `speak()` call resolve without falling back to another voice.
 */
export function abortSpeech(): void {
  speakGeneration++;
  try {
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
 * starts at once. Does nothing on the browser voice path.
 */
export function prefetchSpeech(text: string | undefined, opts: { rate?: number } = {}): void {
  const trimmed = text?.trim();
  if (trimmed) void fetchServerAudioUrl(trimmed, opts.rate ?? 0.95);
}

/**
 * Speaks text aloud, resolving once speech finishes. Tries the Azure route
 * first, then the browser voice. Resolves immediately (without throwing) if
 * nothing can produce sound, or if abortSpeech() is called mid-utterance.
 */
export async function speak(text: string, opts: { rate?: number } = {}): Promise<void> {
  const rate = opts.rate ?? 0.95;
  const trimmed = text?.trim();
  if (!trimmed) return;
  const gen = ++speakGeneration;

  if (typeof window !== 'undefined' && !serverTtsDisabled) {
    const url = await fetchServerAudioUrl(trimmed, rate);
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
