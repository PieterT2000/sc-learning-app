/**
 * The result of the last microphone test (components/MicTest.tsx), kept on this device in
 * localStorage so Settings can say when it was run and whether it passed.
 */

const STORAGE_KEY = 'catechism-voice-mic-test-v1';

export interface MicTestResult {
  /** When the test finished, as an ISO date. */
  at: string;
  passed: boolean;
  /** The ids of the checks that did not pass (the step ids in components/MicTest.tsx). */
  failed: string[];
}

export function loadMicTest(): MicTestResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (raw && typeof raw.at === 'string' && typeof raw.passed === 'boolean' && Array.isArray(raw.failed)) return raw as MicTestResult;
  } catch {
    // unreadable: treated as never run
  }
  return null;
}

export function saveMicTest(result: MicTestResult): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    // storage full or blocked: the result is still shown for this visit
  }
}

/** "today at 14:05", "yesterday at 14:05", else "21 Dec 2026 at 14:05". */
export function describeWhen(iso: string, now = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'at an unknown time';
  const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `${at.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} at ${time}`;
}
