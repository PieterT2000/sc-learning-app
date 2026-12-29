/**
 * Keeps the Android app's home-screen widgets (android/) up to date, with the catechism last shown. That app is this site opened in Chrome, and it
 * opens a message channel to the page. Anywhere else no channel arrives and nothing here runs.
 */
import { catechism } from './catechism';
import { checkOffline } from './connection';
import { jumpInAhead } from './jumpIn';
import { getMarkCounts, getTotalQuestions, loadProgress } from './progressStore';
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

/** Whether sound may play without a tap first. While it may not, resume() never settles. */
async function soundAllowed(): Promise<boolean> {
  const ctx = new AudioContext();
  await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 500))]).catch(() => {});
  const allowed = ctx.state === 'running';
  void ctx.close();
  return allowed;
}

/**
 * True, once, if the page was opened by the Jump in widget (/?start=jump-in) and a session can start by itself.
 * Without sound the questions would pass in silence, so Home stays, with its Jump in button a tap away.
 */
export async function openedByJumpIn(): Promise<boolean> {
  const url = new URL(location.href);
  if (url.searchParams.get('start') !== 'jump-in') return false;
  url.searchParams.delete('start'); // so a reload doesn't start another session
  history.replaceState(history.state, '', url);
  return !(await checkOffline()) && (await soundAllowed());
}
