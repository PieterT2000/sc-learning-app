/**
 * Keeps the Android app's home-screen widgets (android/) up to date. That app is this site opened in Chrome, and it
 * opens a message channel to the page. Anywhere else no channel arrives and nothing here runs.
 */
import { jumpInAhead } from './jumpIn';
import { getAllQuestions, getMarkCounts, getTotalQuestions, loadProgress, loadSettings, questionMark } from './progressStore';
import { loadSessions } from './sessionStore';
import { windowImage } from './windowGlass';

const WINDOW_PX = 720;
// Android drops messages once about 500 KB are waiting, and each character takes 2 bytes: room for two pictures.
const MAX_PICTURE_CHARS = 110_000;

let port: MessagePort | null = null;
/** Whether this is running in the Android app. */
export const inAndroidApp = () => !!port;
let sent = '';
let latest = 0;

/** The window as a WebP data URL, or null if it can't be drawn (the widget then keeps the picture it has). */
async function windowPicture(progress: ReturnType<typeof loadProgress>): Promise<string | null> {
  const canvas = await windowImage(progress, WINDOW_PX);
  for (const quality of [0.8, 0.65, 0.5, 0.3]) {
    const picture = canvas?.toDataURL('image/webp', quality);
    if (picture && picture.length < MAX_PICTURE_CHARS) return picture;
  }
  return null;
}

/** Sends what the widgets show, if it has changed since it was last sent. */
export async function updateAndroidWidgets(): Promise<void> {
  if (!port) return;
  const progress = loadProgress();
  const sessions = loadSessions();
  // The grades too: they go with time, without a new answer.
  const key = JSON.stringify([progress.questions, sessions, getAllQuestions().map((q) => questionMark(progress, q.id))]);
  if (key === sent) return;
  sent = key;
  const run = ++latest;
  const jump = jumpInAhead(progress, sessions);
  const { none, bronze, silver, gold } = getMarkCounts(progress);
  const tally = `${none + bronze + silver + gold} of ${getTotalQuestions()} answered, ${gold} gold`;
  const picture = await windowPicture(progress).catch(() => null);
  if (run !== latest) return; // a newer one is on its way
  port.postMessage(JSON.stringify({ jump, tally, window: picture }));
}

if (typeof window !== 'undefined') {
  // Set up as the script loads, not in an effect: the app opens the channel once the page has loaded.
  window.addEventListener('message', (e) => {
    // Only the app: another site that opened this one could send a port too, and would be given the progress.
    // Chrome gives its address as android-app://catechesis.co.uk, with no slash at the end.
    const fromApp = e.origin === location.origin || `${e.origin}/`.startsWith(`android-app://${location.hostname}/`);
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
