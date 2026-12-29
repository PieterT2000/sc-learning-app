/**
 * Keeps the Android app's home-screen widgets (android/) up to date, with the catechism last shown. That app is this site opened in Chrome, and it
 * opens a message channel to the page. Anywhere else no channel arrives and nothing here runs.
 */
import { catechism } from './catechism';
import { jumpInAhead } from './jumpIn';
import { getMarkCounts, getTotalQuestions, loadProgress, loadSettings } from './progressStore';
import { loadSessions } from './sessionStore';
import { windowImage } from './windowGlass';

const WINDOW_PX = 720;
// Android refuses a message near 1 MB, and each character takes 2 bytes.
const MAX_PICTURE_CHARS = 350_000;

let port: MessagePort | null = null;
let sent = '';

/** The window as a WebP data URL, or null if it can't be drawn (the widget then keeps the picture it has). */
async function windowPicture(progress: ReturnType<typeof loadProgress>): Promise<string | null> {
  const picture = (await windowImage(progress, WINDOW_PX))?.toDataURL('image/webp', 0.85);
  return picture && picture.length < MAX_PICTURE_CHARS ? picture : null;
}

/** Sends what the widgets show, if it has changed since it was last sent. */
export async function updateAndroidWidgets(): Promise<void> {
  if (!port) return;
  const progress = loadProgress();
  const sessions = loadSessions();
  const key = JSON.stringify([catechism, progress.questions, sessions]);
  if (key === sent) return;
  sent = key;
  const jump = jumpInAhead(progress, sessions);
  const { none, bronze, silver, gold } = getMarkCounts(progress);
  const tally = `${none + bronze + silver + gold} of ${getTotalQuestions()} answered, ${gold} gold`;
  const picture = await windowPicture(progress).catch(() => null);
  if (sent !== key) return; // newer progress is already on its way
  port.postMessage(JSON.stringify({ jump, tally, window: picture }));
}

if (typeof window !== 'undefined') {
  // Set up as the script loads, not in an effect: the app opens the channel once the page has loaded.
  window.addEventListener('message', (e) => {
    // Only the app: another site that opened this one could send a port too, and would be given the progress.
    const fromApp = e.origin === location.origin || e.origin.startsWith(`android-app://${location.hostname}/`);
    if (!fromApp || !e.ports[0]) return;
    port = e.ports[0];
    sent = '';
    void updateAndroidWidgets();
  });
}

let mic: MediaStream | null = null;

/** Lets go of the microphone openedByJumpIn() holds. */
export function releaseMic(): void {
  mic?.getTracks().forEach((t) => t.stop());
  mic = null;
}

/**
 * True, once, if the page was opened by the Jump in widget (/?start=jump-in), and a session should start by itself.
 *
 * Chrome plays no sound before the page's first tap, except while the page is using the microphone. So for a spoken
 * session the microphone is held open until that tap, or until the session ends (app/page.tsx). Without it (typed
 * answers, or permission refused) the session still starts, with the question on screen, and is silent until a tap.
 */
export async function openedByJumpIn(): Promise<boolean> {
  const url = new URL(location.href);
  if (url.searchParams.get('start') !== 'jump-in') return false;
  url.searchParams.delete('start'); // so a reload doesn't start another session
  history.replaceState(history.state, '', url);
  if (loadSettings().answerStyle !== 'type') {
    // As it is, with nothing done to it: Android would otherwise treat this as a call and play the voice as one.
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    mic = (await navigator.mediaDevices?.getUserMedia({ audio }).catch(() => null)) ?? null;
    window.addEventListener('pointerup', releaseMic, { once: true });
  }
  return true;
}
