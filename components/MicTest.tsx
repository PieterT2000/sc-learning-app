'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, Copy, Loader, Mail, Volume2 } from 'lucide-react';
import { extensionForMimeType, getSupportedMimeType } from '@/lib/audioFormat';
import { HANDS_FREE_CONFIG as CFG } from '@/lib/handsFreeConfig';
import { describeWhen, loadMicTest, saveMicTest, type MicTestResult } from '@/lib/micTestStore';
import { mailtoLink, SUPPORT_EMAIL } from '@/lib/support';
import { abortSpeech, primeVoices, speak } from '@/lib/tts';
import { startVoiceActivityMonitor } from '@/lib/voiceActivity';

/**
 * Checks, in plain words, that the app can hear and understand you on this device.
 *
 * It runs the same steps as a session, one after another: the microphone before and after the
 * question is read aloud, and again on a new stream; the level meter that hears when you stop;
 * the answer recording with the voice-command recording beside it; and each sent to /api/transcribe.
 * What each step did is also written down as a report, which can be emailed to support or copied,
 * so a problem on a phone we don't have can be sent back.
 */

const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus'];

const LINE = "Man's chief end is to glorify God, and to enjoy him for ever.";
/** Quiet after speech that ends a step. */
const QUIET_MS = 2500;
/** With no speech heard at all (the mic may be dead), how long before moving on. */
const NO_SPEECH_MS = 10_000;
/** Failsafe for a noisy room where the quiet never comes. */
const MAX_MS = 30_000;
/** A level below this over a whole step means the recording is silent. */
const SILENT_RMS = 0.005;

const trackState = (s: MediaStream) => {
  const t = s.getAudioTracks()[0];
  return t ? `${t.label || 'no label'}, ${t.readyState}${t.muted ? ', muted' : ''}${t.enabled ? '' : ', disabled'}` : 'no track';
};

type StepId = 'mic' | 'before' | 'after' | 'again' | 'words';
type Status = 'wait' | 'run' | 'ok' | 'problem';
interface Step {
  id: StepId;
  label: string;
  status: Status;
  note?: string;
}

const STEP_LABELS: Record<StepId, string> = {
  mic: 'Microphone found',
  before: 'Hears you speak',
  after: 'Hears you after the question is read aloud',
  again: 'Hears you after reopening the microphone',
  words: 'Understands what you say',
};
/** What a step that did not pass means, for the line saying how the last test went. */
const STEP_FAILURE: Record<StepId, string> = {
  mic: "can't open the microphone",
  before: "can't hear you speak",
  after: "can't hear you after the question is read aloud",
  again: "can't hear you after reopening the microphone",
  words: "can't understand what you say",
};
const STEP_ORDER = Object.keys(STEP_LABELS) as StepId[];
/** Thrown inside a test that was left part way, to stop it at the next step. */
const LEFT = new Error('left the microphone test');
const freshSteps = (): Step[] => STEP_ORDER.map((id) => ({ id, label: STEP_LABELS[id], status: 'wait' }));

/** What went wrong, in words for the person using it. */
function micProblem(errName: string): string {
  if (errName === 'NotAllowedError' || errName === 'SecurityError') {
    return 'The microphone is blocked for this site. Allow it in your browser or phone settings, then run the test again.';
  }
  if (errName === 'NotFoundError' || errName === 'OverconstrainedError') return 'No microphone was found on this device.';
  if (errName === 'NotReadableError') return 'The microphone is in use by another app. Close it and run the test again.';
  return 'The app could not open the microphone.';
}

const primary = 'flex h-[50px] w-full lg:max-w-[320px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border-0 bg-accent text-base font-medium text-white no-underline disabled:opacity-60';
const secondary = 'flex h-[44px] w-full lg:max-w-[320px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-accent bg-white text-base font-medium text-accent no-underline';

export function MicTest() {
  const [steps, setSteps] = useState<Step[]>(freshSteps);
  const [started, setStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [prompt, setPrompt] = useState('');
  const [level, setLevel] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  const [clipUrl, setClipUrl] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);
  // The last finished test on this device, read after the page loads (it is not known on the server).
  const [last, setLast] = useState<MicTestResult | null>(null);
  const logRef = useRef<string[]>([]);
  // Leaving the screen part way stops the test: no more speaking, recording or sending.
  const leftRef = useRef(false);
  const streamsRef = useRef(new Set<MediaStream>());
  const clipUrlRef = useRef('');
  clipUrlRef.current = clipUrl;

  useEffect(() => setLast(loadMicTest()), []);
  useEffect(() => {
    leftRef.current = false; // React's development double mount runs the cleanup once first
    const streams = streamsRef.current;
    return () => {
      leftRef.current = true;
      abortSpeech();
      streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
      streams.clear();
      if (clipUrlRef.current) URL.revokeObjectURL(clipUrlRef.current);
    };
  }, []);

  const log = (line: string) => {
    logRef.current = [...logRef.current, line];
    setLines(logRef.current);
  };
  const setStep = (id: StepId, status: Status, note?: string) =>
    setSteps((cur) => cur.map((s) => (s.id === id ? { ...s, status, note } : s)));

  const run = async () => {
    primeVoices(); // inside the tap, as Start does
    logRef.current = [];
    setLines([]);
    if (clipUrl) URL.revokeObjectURL(clipUrl);
    setClipUrl('');
    setSteps(freshSteps());
    setProblems([]);
    setShowDetails(false);
    setCopied(false);
    setStarted(true);
    setRunning(true);
    const advice: string[] = [];
    const outcome: Partial<Record<StepId, string>> = {};
    const stillHere = () => {
      if (leftRef.current) throw LEFT;
    };
    const finish = (id: StepId, status: 'ok' | 'problem', note?: string) => {
      setStep(id, status, note);
      outcome[id] = `${status}${note ? ` (${note})` : ''}`;
      if (status === 'problem' && note) advice.push(note);
    };
    try {
      log(`Catechesis microphone test, ${new Date().toISOString()}`);
      log(`Browser: ${navigator.userAgent}`);
      log(`Secure: ${window.isSecureContext}, installed app: ${window.matchMedia('(display-mode: standalone)').matches}`);
      if (!('MediaRecorder' in window)) {
        log('FAIL: no MediaRecorder in this browser');
        finish('mic', 'problem', "This browser can't record audio. Try the latest Safari, Chrome or Edge.");
        return;
      }
      log(`Formats: ${MIME_TYPES.map((t) => `${t}=${MediaRecorder.isTypeSupported(t) ? 'yes' : 'no'}`).join(', ')}`);
      const mimeType = getSupportedMimeType();
      log(`Chosen format: ${mimeType || '(browser default)'}`);

      const options = { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: CFG.audioBitsPerSecond };
      let micError = '';
      const open = async (label: string) => {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamsRef.current.add(s);
          if (leftRef.current) s.getTracks().forEach((t) => t.stop());
          stillHere();
          log(`${label}: ok (${trackState(s)})`);
          return s;
        } catch (err) {
          if (err === LEFT) throw err;
          micError = err instanceof Error ? err.name : 'Error';
          log(`FAIL ${label}: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
          return null;
        }
      };

      // Records the stream with the level meter running, as a session's listening does, until
      // QUIET_MS of quiet after speech; if no speech is heard (a dead mic), gives up after
      // NO_SPEECH_MS. `withCommand` adds the voice-command listener's second recorder alongside.
      const listen = async (stream: MediaStream, label: string, withCommand: boolean) => {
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
        let heardAt = 0;
        let lastLoudAt = 0;
        const startedAt = performance.now();
        setPrompt(`Say: “${LINE}”`);
        const vad = startVoiceActivityMonitor(stream, (rms) => {
          maxRms = Math.max(maxRms, rms);
          setLevel(rms);
          if (rms < CFG.speechRmsThreshold) return;
          lastLoudAt = performance.now();
          if (!heardAt) heardAt = lastLoudAt;
        });
        // Checked on a timer as well as by the meter, so a meter that never runs still ends the step.
        const endedBy = await new Promise<string>((resolve) => {
          const check = setInterval(() => {
            const now = performance.now();
            const left = leftRef.current && 'left the test';
            const end = left || heardAt
              ? now - lastLoudAt > QUIET_MS && 'quiet after speech'
              : now - startedAt > NO_SPEECH_MS && 'no speech heard';
            const failsafe = now - startedAt > MAX_MS && 'time limit';
            if (end || failsafe) {
              clearInterval(check);
              resolve((end || failsafe) as string);
            }
          }, 100);
        });
        vad.stop();
        setLevel(0);
        setPrompt('');
        recs.forEach(({ r }) => r.stop());
        const blobs = await Promise.all(recs.map(({ done }) => done));
        stillHere();
        // About 4 KB a second when there is sound; far less means the recording is silent.
        const silent = maxRms < SILENT_RMS;
        const secs = ((performance.now() - startedAt) / 1000).toFixed(1);
        log(`${label}: ${secs} s, ended by ${endedBy}, loudest ${maxRms.toFixed(3)}, ${blobs.map((b) => `${b.size} bytes`).join(' + ')}, ${trackState(stream)}${silent ? '  SILENT' : ''}`);
        return { blobs, silent };
      };

      const send = async (name: string, blob: Blob, extra: Record<string, string>) => {
        const form = new FormData();
        form.append('audio', blob, `${name}.${extensionForMimeType(blob.type)}`);
        for (const [k, v] of Object.entries(extra)) form.append(k, v);
        try {
          const res = await fetch('/api/transcribe', { method: 'POST', body: form });
          const data = await res.json().catch(() => ({}));
          log(res.ok ? `${name} heard (${data.provider}): "${data.transcript}"` : `FAIL ${name}: ${res.status} ${data.error ?? ''}`);
          return res.ok ? { text: String(data.transcript ?? '') } : { error: `${res.status}` };
        } catch (err) {
          log(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
          return { error: 'no connection' };
        }
      };

      // 1. The microphone before anything is read aloud.
      setStep('mic', 'run');
      const first = await open('Mic');
      if (!first) {
        finish('mic', 'problem', micProblem(micError));
        return;
      }
      finish('mic', 'ok');
      setStep('before', 'run');
      const { blobs: [before], silent: beforeSilent } = await listen(first, '1 of 3', false);
      if (beforeSilent) {
        finish('before', 'problem', "We couldn't hear you. Check that you spoke up and that nothing is covering the microphone.");
      } else {
        finish('before', 'ok');
      }

      // 2. The session reads the question aloud with the microphone still open.
      setStep('after', 'run');
      const spokeAt = performance.now();
      let browserVoice = false;
      const poll = setInterval(() => (browserVoice ||= !!window.speechSynthesis?.speaking), 100);
      await speak('Now say it a second time.');
      clearInterval(poll);
      stillHere();
      log(`Read aloud in ${Math.round(performance.now() - spokeAt)} ms with the ${browserVoice ? 'browser' : 'server'} voice; mic now ${trackState(first)}`);
      const { blobs: [after, command], silent: afterSilent } = await listen(first, '2 of 3', true);
      first.getTracks().forEach((t) => t.stop());

      // 3. A new microphone stream opened after the speech.
      setStep('again', 'run');
      await speak('And once more.');
      stillHere();
      const second = await open('New mic after speech');
      const fresh = second ? await listen(second, '3 of 3', false) : null;
      second?.getTracks().forEach((t) => t.stop());
      const againOk = !!fresh && !fresh.silent;

      if (!afterSilent) {
        finish('after', 'ok');
      } else if (againOk) {
        // Some phones go quiet while the app speaks; the app opens the microphone afresh for each question.
        finish('after', 'ok', 'This phone goes quiet while the app speaks, so the app reopens the microphone for each question.');
      } else {
        finish('after', 'problem', "We couldn't hear you after the question was read aloud.");
      }
      if (againOk) finish('again', 'ok');
      else finish('again', 'problem', second ? "We couldn't hear you after the microphone was reopened." : micProblem(micError));

      setClipUrl(URL.createObjectURL(after));
      setStep('words', 'run');
      const results = await Promise.all([
        send('1 before speech', before, { questionId: '1' }),
        send('2 after speech', after, { questionId: '1' }),
        send('2 command', command, { purpose: 'trigger' }),
        ...(fresh ? [send('3 new mic', fresh.blobs[0], { questionId: '1' })] : []),
      ]);
      stillHere();
      const [r1, , , r3] = results;
      const answers = [r1, r3].filter((r): r is { text: string } => !!r && 'text' in r);
      const unreachable = [r1, r3].filter((r) => r && 'error' in r).length;
      const matches = answers.some((r) => /glorif|chief end/i.test(r.text));
      if (matches) {
        finish('words', 'ok');
      } else if (answers.length) {
        const heard = answers.map((r) => r.text).find(Boolean);
        finish(
          'words',
          'problem',
          heard
            ? `The speech service heard “${heard.slice(0, 80)}” instead of the test line.`
            : "The speech service didn't hear any words. Speak clearly and a little louder."
        );
      } else if (unreachable) {
        finish('words', 'problem', "We couldn't reach the speech service. Check your internet connection and try again.");
      } else {
        finish('words', 'problem', "There was nothing to send to the speech service because we couldn't hear you.");
      }
    } catch (err) {
      if (err === LEFT) return; // nothing to show or save for a test left part way
      log(`FAIL: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
      advice.push('The test stopped part way because of an unexpected error.');
    } finally {
      if (leftRef.current) return;
      log(`Result: ${STEP_ORDER.map((id) => `${id}=${outcome[id] ?? 'not run'}`).join('; ')}`);
      const result: MicTestResult = {
        at: new Date().toISOString(),
        passed: advice.length === 0,
        failed: STEP_ORDER.filter((id) => outcome[id]?.startsWith('problem')),
      };
      saveMicTest(result);
      setLast(result);
      setProblems(advice);
      setPrompt('');
      setLevel(0);
      setRunning(false);
      // A step cut off part way is a problem; one never reached says so, in grey.
      setSteps((cur) =>
        cur.map((s) =>
          s.status === 'run' ? { ...s, status: 'problem', note: s.note ?? 'The test stopped before this finished.' } : s.status === 'wait' ? { ...s, note: 'Not checked.' } : s
        )
      );
    }
  };

  const report = lines.join('\n');
  const finished = started && !running;
  const allGood = finished && problems.length === 0;
  const mailHref = mailtoLink(
    'Catechesis microphone test',
    `Hello,\n\nI ran the microphone test in Catechesis. What I noticed (optional):\n\n\n\n--- Diagnostics (made by the app) ---\n${report}\n`
  );
  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      setShowDetails(true); // no clipboard: show the report so it can be selected by hand
    }
  };

  return (
    <div className="-mx-[22px] max-h-[70dvh] overflow-y-auto overscroll-contain px-[22px]">
      <p className="mt-2 text-[15px] leading-relaxed text-[#444]">
        Checks that the app can hear you and understand you on this device. It takes about a minute: you will be asked to say a short line three times. Find a quiet spot and turn the volume up.
      </p>

      {!running && (
        <div className="mt-3 flex items-start gap-2 text-[14px] leading-snug" role="status">
          {last ? (
            <>
              {last.passed ? (
                <CircleCheck size={20} strokeWidth={2.25} className="mt-px flex-none text-diff-ok" aria-hidden />
              ) : (
                <CircleAlert size={20} strokeWidth={2.25} className="mt-px flex-none text-diff-bad" aria-hidden />
              )}
              <span className="text-ink">
                Last test {describeWhen(last.at)}:{' '}
                <strong className={`font-semibold ${last.passed ? 'text-diff-ok' : 'text-diff-bad'}`}>{last.passed ? 'passed' : 'not passed'}</strong>
                {!started && !last.passed && last.failed.length > 0 && <span className="text-muted"> ({last.failed.filter((id): id is StepId => id in STEP_FAILURE).map((id) => STEP_FAILURE[id]).join('; ')})</span>}
              </span>
            </>
          ) : (
            <span className="text-muted">The test has not been run on this device yet.</span>
          )}
        </div>
      )}

      {!started && (
        <button onClick={run} className={`${primary} mt-4`}>
          Run the microphone test
        </button>
      )}

      {started && (
        <ul className="mt-4 space-y-2.5">
          {steps.map((s) => (
            <li key={s.id} className="flex items-start gap-3">
              <span className="mt-0.5 flex-none">
                {s.status === 'ok' ? (
                  <CircleCheck size={22} strokeWidth={2.25} className="text-diff-ok" aria-label="Passed" />
                ) : s.status === 'problem' ? (
                  <CircleAlert size={22} strokeWidth={2.25} className="text-diff-bad" aria-label="Problem" />
                ) : s.status === 'run' ? (
                  <Loader size={22} strokeWidth={2.25} className="animate-spin text-accent motion-reduce:animate-none" aria-label="Checking" />
                ) : (
                  <span className="block h-[22px] w-[22px] rounded-full border-2 border-line" aria-label="Waiting" />
                )}
              </span>
              <div>
                <div className={`text-[15px] ${s.status === 'wait' ? 'text-muted' : 'font-medium text-ink'}`}>{s.label}</div>
                {s.note && <div className={`mt-0.5 text-[13px] leading-snug ${s.status === 'problem' ? 'text-diff-bad' : 'text-muted'}`}>{s.note}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {running && prompt && (
        <div className="mt-4 rounded-2xl border-[1.5px] border-accent bg-accent-soft p-4" role="status" aria-live="polite">
          <div className="text-[15px] font-medium leading-snug text-ink">{prompt}</div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white" aria-hidden>
            <div className="h-full rounded-full bg-accent transition-[width] duration-100" style={{ width: `${Math.min(100, level * 600)}%` }} />
          </div>
          <div className="mt-1.5 text-[13px] text-muted">The bar moves when the app hears you. It moves on once you stop talking.</div>
        </div>
      )}

      {finished && (
        <div className={`mt-4 rounded-2xl p-4 ${allGood ? 'bg-diff-ok-bg' : 'bg-diff-bad-bg'}`} role="status">
          <div className={`text-[16px] font-semibold ${allGood ? 'text-diff-ok' : 'text-diff-bad'}`}>
            {allGood ? 'Everything works' : "Something isn't working"}
          </div>
          <p className="mt-1 text-[14px] leading-snug text-ink">
            {allGood
              ? 'Your microphone and the speech service are both fine. If answers still go wrong in a session, send us the diagnostics below and we will take a look.'
              : 'You can run the test again. If it keeps failing, send us the diagnostics below and we will find out why.'}
          </p>
        </div>
      )}

      {finished && (
        <div className="mt-4 space-y-2.5">
          <a href={mailHref} className={primary}>
            <Mail size={20} strokeWidth={2.25} aria-hidden /> Email diagnostics to support
          </a>
          <p className="text-[13px] leading-snug text-muted">
            Opens your email app with the report filled in, addressed to {SUPPORT_EMAIL}. You can read it and add a note before pressing Send. Nothing is sent until you do.
            Your voice recording is never included. No email app? Copy the diagnostics and send them to that address.
          </p>
          <button onClick={copyReport} className={secondary}>
            <Copy size={18} strokeWidth={2.25} aria-hidden /> {copied ? 'Copied' : 'Copy diagnostics'}
          </button>
          <button onClick={run} className={secondary}>
            Run the test again
          </button>
        </div>
      )}

      {started && (
        <div className="mb-2 mt-4 border-t border-line pt-3">
          <button
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
            className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-left text-[14px] text-accent"
          >
            What the diagnostics contain
            <ChevronDown size={18} strokeWidth={2.25} className={`transition-transform ${showDetails ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {showDetails && (
            <>
              <section className="mt-3">
                <h3 className="m-0 text-[14px] font-semibold text-ink">Sent in the email</h3>
                <p className="mt-1 text-[13px] leading-snug text-muted">
                  This text is what the email and Copy diagnostics contain: your browser and device details, the name of your microphone, how loud each recording was, and what the speech service heard from the test line. No account details, and nothing from your progress.
                </p>
                <pre className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-card p-3 text-[12px] leading-snug text-ink">{report}</pre>
              </section>
              {clipUrl && (
                <section className="mt-4 rounded-2xl border-[1.5px] border-dashed border-line p-3">
                  <h3 className="m-0 flex items-center gap-1.5 text-[14px] font-semibold text-ink">
                    <Volume2 size={16} strokeWidth={2.25} aria-hidden /> Your recording: not sent
                  </h3>
                  <p className="mt-1 text-[13px] leading-snug text-muted">
                    This is not part of the email or the copied diagnostics, and it is not sent anywhere. It stays on this device, only so you can play it and hear what the microphone picked up. It is gone when you leave this page.
                  </p>
                  <audio controls src={clipUrl} className="mt-2 w-full" />
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
