'use client';

import { useRef, useState } from 'react';
import { extensionForMimeType, getSupportedMimeType } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG as CFG } from '@/lib/handsFreeConfig';
import { primeVoices, speak } from '@/lib/tts';
import { startVoiceActivityMonitor } from '@/lib/voiceActivity';

/**
 * Runs the same steps as a session, one after another, and writes down what each did:
 * the microphone before and after the question is read aloud, and again with a new stream;
 * the level meter that hears when you stop; the answer recording with the voice-command
 * recording beside it; and each sent to /api/transcribe. The report can be copied or
 * shared, so someone on a phone we don't have can send it back.
 */

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];

const trackState = (s: MediaStream) => {
  const t = s.getAudioTracks()[0];
  return t ? `${t.label || 'no label'}, ${t.readyState}${t.muted ? ', muted' : ''}${t.enabled ? '' : ', disabled'}` : 'no track';
};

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

      const options = { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: CFG.audioBitsPerSecond };
      const open = async (label: string) => {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          log(`${label}: ok (${trackState(s)})`);
          return s;
        } catch (err) {
          log(`FAIL ${label}: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
          return null;
        }
      };

      // Records `ms` of the stream with the level meter running, as a session's listening does.
      // `withCommand` adds the voice-command listener's second recorder alongside.
      const listen = async (stream: MediaStream, label: string, ms: number, withCommand: boolean) => {
        const record = () => {
          const chunks: Blob[] = [];
          const r = new MediaRecorder(stream, options);
          r.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
          const done = new Promise<Blob>((resolve) => {
            r.onstop = () => resolve(new Blob(chunks, { type: r.mimeType || mimeType || 'audio/webm' }));
          });
          r.start();
          return { r, done };
        };
        const recs = withCommand ? [record(), record()] : [record()];
        let maxRms = 0;
        const vad = startVoiceActivityMonitor(stream, (rms) => (maxRms = Math.max(maxRms, rms)));
        setPhase(`${label}: say "Man's chief end is to glorify God, and to enjoy him for ever." (${ms / 1000} s)`);
        await new Promise((r) => setTimeout(r, ms));
        vad.stop();
        recs.forEach(({ r }) => r.stop());
        const blobs = await Promise.all(recs.map(({ done }) => done));
        // About 4 KB a second when there is sound; far less means the recording is silent.
        const silent = maxRms < 0.005 ? '  SILENT' : '';
        log(`${label}: loudest ${maxRms.toFixed(3)}, ${blobs.map((b) => `${b.size} bytes`).join(' + ')}, ${trackState(stream)}${silent}`);
        return blobs;
      };

      const send = async (name: string, blob: Blob, extra: Record<string, string>) => {
        const form = new FormData();
        form.append('audio', blob, `${name}.${extensionForMimeType(blob.type)}`);
        for (const [k, v] of Object.entries(extra)) form.append(k, v);
        try {
          const res = await fetch('/api/transcribe', { method: 'POST', body: form });
          const data = await res.json().catch(() => ({}));
          log(res.ok ? `${name} heard (${data.provider}): "${data.transcript}"` : `FAIL ${name}: ${res.status} ${data.error ?? ''}`);
        } catch (err) {
          log(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      };

      // 1. The microphone before anything is read aloud.
      const first = await open('Mic');
      if (!first) return;
      const [before] = await listen(first, '1 of 3, before speech', 4000, false);

      // 2. The session reads the question aloud with the microphone still open.
      setPhase('Listen…');
      let browserVoice = false;
      const poll = setInterval(() => (browserVoice ||= !!window.speechSynthesis?.speaking), 100);
      const spokeAt = performance.now();
      await speak('Say the first answer now.');
      clearInterval(poll);
      log(`Read aloud in ${Math.round(performance.now() - spokeAt)} ms with the ${browserVoice ? 'browser' : 'server'} voice; mic now ${trackState(first)}`);
      const [after, command] = await listen(first, '2 of 3, same mic after speech', 4000, true);
      first.getTracks().forEach((t) => t.stop());

      // 3. A new microphone stream opened after the speech.
      const second = await open('New mic after speech');
      const [fresh] = second ? await listen(second, '3 of 3, new mic', 4000, false) : [null];
      second?.getTracks().forEach((t) => t.stop());

      setClipUrl(URL.createObjectURL(after));
      setPhase('Sending…');
      await Promise.all([
        send('1 before speech', before, { questionId: '1' }),
        send('2 after speech', after, { questionId: '1' }),
        send('2 command', command, { purpose: 'trigger' }),
        ...(fresh ? [send('3 new mic', fresh, { questionId: '1' })] : []),
      ]);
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
        Checks each step the app uses to hear an answer. Tap Run, then say the line each of the three times it is shown. Send the report to whoever asked.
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
