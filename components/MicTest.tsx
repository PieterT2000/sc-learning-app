'use client';

import { useRef, useState } from 'react';
import { extensionForMimeType, getSupportedMimeType } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG as CFG } from '@/lib/handsFreeConfig';
import { primeVoices, speak } from '@/lib/tts';
import { startVoiceActivityMonitor } from '@/lib/voiceActivity';

/**
 * Runs the same steps as a session, one after another, and writes down what each did:
 * the microphone, the level meter that hears when you stop, the answer's recording with
 * the voice-command recording beside it, and both sent to /api/transcribe. The report
 * can be copied or shared, so someone on a phone we don't have can send it back.
 */

const RECORD_MS = 6000;
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];

export function MicTest() {
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState('');
  const [clipUrl, setClipUrl] = useState('');
  const logRef = useRef<string[]>([]);

  const log = (line: string) => {
    logRef.current = [...logRef.current, line];
    setLines(logRef.current);
  };

  const run = async () => {
    primeVoices(); // inside the tap, as Start does
    logRef.current = [];
    setLines([]);
    setClipUrl('');
    setRunning(true);
    try {
      log(`Browser: ${navigator.userAgent}`);
      log(`Secure: ${window.isSecureContext}, installed app: ${window.matchMedia('(display-mode: standalone)').matches}`);
      if (!('MediaRecorder' in window)) return log('FAIL: no MediaRecorder in this browser');
      log(`Formats: ${MIME_TYPES.map((t) => `${t}=${MediaRecorder.isTypeSupported(t) ? 'yes' : 'no'}`).join(', ')}`);
      const mimeType = getSupportedMimeType();
      log(`Chosen format: ${mimeType || '(browser default)'}`);

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const t = stream.getAudioTracks()[0];
        log(`Mic: ok (${t?.label || 'no label'}, ${t?.readyState})`);
      } catch (err) {
        return log(`FAIL mic: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
      }

      // The session reads the question aloud with the microphone already open.
      setPhase('Listen…');
      const spokeAt = performance.now();
      await speak('Say the first answer now.');
      log(`Spoke the prompt in ${Math.round(performance.now() - spokeAt)} ms`);

      const options = { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: CFG.audioBitsPerSecond };
      const record = (name: string) => {
        const chunks: Blob[] = [];
        const r = new MediaRecorder(stream, options);
        r.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
        r.onerror = (e) => log(`FAIL ${name} recorder error: ${String((e as unknown as { error?: unknown }).error ?? e)}`);
        const done = new Promise<Blob>((resolve) => {
          r.onstop = () => resolve(new Blob(chunks, { type: r.mimeType || mimeType || 'audio/webm' }));
        });
        r.start();
        return { r, done, chunks };
      };
      const answer = record('answer');
      const command = record('command'); // the voice-command listener's second recorder

      let maxRms = 0;
      let speakingFrames = 0;
      const vad = startVoiceActivityMonitor(stream, (rms) => {
        maxRms = Math.max(maxRms, rms);
        if (rms > CFG.speechRmsThreshold) speakingFrames++;
      });
      setPhase(`Speak now: "Man's chief end is to glorify God, and to enjoy him for ever." (${RECORD_MS / 1000} s)`);
      await new Promise((r) => setTimeout(r, RECORD_MS));
      vad.stop();
      log(`Level meter: loudest ${maxRms.toFixed(3)}, ${speakingFrames} frames above ${CFG.speechRmsThreshold}${maxRms < 0.005 ? '  FAIL: hears nothing, so the app never knows you spoke' : ''}`);

      answer.r.stop();
      command.r.stop();
      const [a, c] = await Promise.all([answer.done, command.done]);
      stream.getTracks().forEach((t) => t.stop());
      log(`Answer recording: ${a.size} bytes, ${answer.chunks.length} pieces, type ${a.type}`);
      log(`Command recording: ${c.size} bytes, ${command.chunks.length} pieces, type ${c.type}`);
      setClipUrl(URL.createObjectURL(a));

      setPhase('Sending…');
      const send = async (name: string, blob: Blob, extra: Record<string, string>) => {
        const form = new FormData();
        form.append('audio', blob, `${name}.${extensionForMimeType(blob.type)}`);
        for (const [k, v] of Object.entries(extra)) form.append(k, v);
        const started = performance.now();
        try {
          const res = await fetch('/api/transcribe', { method: 'POST', body: form });
          const data = await res.json().catch(() => ({}));
          const ms = Math.round(performance.now() - started);
          log(
            res.ok
              ? `${name} transcript (${data.provider}, ${ms} ms): "${data.transcript}"`
              : `FAIL ${name} transcript: ${res.status} ${data.error ?? ''}`
          );
        } catch (err) {
          log(`FAIL ${name} transcript: ${err instanceof Error ? err.message : String(err)}`);
        }
      };
      await Promise.all([send('answer', a, { questionId: '1' }), send('command', c, { purpose: 'trigger' })]);
    } catch (err) {
      log(`FAIL: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
    } finally {
      setPhase('');
      setRunning(false);
    }
  };

  const report = lines.join('\n');
  const shareReport = async () => {
    if (navigator.share) await navigator.share({ title: 'Microphone test', text: report }).catch(() => {});
    else await navigator.clipboard?.writeText(report);
  };

  return (
    <div className="-mx-[22px] max-h-[70vh] overflow-y-auto px-[22px]">
      <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
        Checks each step the app uses to hear an answer. Tap Run, then say the line shown. Send the report to whoever asked.
      </p>
      <button
        onClick={run}
        disabled={running}
        className="mt-3 h-[50px] w-full cursor-pointer rounded-[14px] border-0 bg-accent text-base font-medium text-white disabled:opacity-60"
      >
        {running ? 'Running…' : 'Run microphone test'}
      </button>
      {phase && <p className="mt-3 text-[15px] font-medium text-ink">{phase}</p>}
      {clipUrl && <audio controls src={clipUrl} className="mt-3 w-full" />}
      {report && (
        <>
          <pre className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-card p-3 text-[12px] leading-snug text-ink">{report}</pre>
          {!running && (
            <button
              onClick={shareReport}
              className="mb-2 mt-3 h-[44px] w-full cursor-pointer rounded-[14px] border-[1.5px] border-accent bg-white text-base font-medium text-accent"
            >
              Share report
            </button>
          )}
        </>
      )}
    </div>
  );
}
