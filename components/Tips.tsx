'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { markUsed, saveTips, setPresenter, type Tip, type TipWords } from '@/lib/tips';

/**
 * Draws the pop-ups in lib/tips.ts: the page dims a little, what the pop-up is about stays bright, and a bubble
 * points at it. The page underneath still works, so people can press the thing itself instead of Next.
 *
 * It finds things by their `data-tip` name on the page, and notes which of those people have used.
 */

const POLL_MS = 60;
/** How long to wait for something to come into view: a page may still be loading or moving. */
const FIND_MS = 5000;
/** Out of sight this long, they have gone elsewhere. */
const GONE_MS = 900;
/** How long a pop-up that has just moved to another page keeps its turn. */
const SETTLE_MS = 2000;
/** After they press the thing itself and there is more to say on the same page (a sheet may be open meanwhile). */
const RETURN_MS = 60_000;
/** In a session, so that someone practising without touching the screen isn't held up. */
const SESSION_MS = 30_000;
const BUBBLE = 280;
const GAP = 20;
const ROOM = 190;

const selector = (at: string) => (at.startsWith('[') ? at : `[data-tip="${at}"]`);

/** On screen, and not behind another page or sheet. */
function inSight(el: Element): boolean {
  if (!el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
  const y = Math.min(innerHeight - 1, Math.max(0, r.top + Math.min(r.height / 2, innerHeight / 2)));
  const top = document.elementFromPoint(x, y);
  return !!top && (el.contains(top) || top.contains(el) || !!top.closest('[data-tips]'));
}

/** The last thing scrolled out from under something, so that it is tried only once. */
let nudged: Element | null = null;

function find(at: string): Element | null {
  // The question nearest the middle of the page, in a zoomed-in Catechism Reference.
  if (at === 'middle') {
    const far = (el: Element) => {
      const r = el.getBoundingClientRect();
      return Math.hypot(r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2);
    };
    return [...document.querySelectorAll('[data-id]')].sort((a, b) => far(a) - far(b))[0] ?? null;
  }
  for (const el of document.querySelectorAll(selector(at))) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.bottom < 0 || r.top > innerHeight)) el.scrollIntoView({ block: 'center' });
    if (inSight(el)) return el;
    // Under a bar at the bottom of the page.
    if (r.width && el !== nudged) {
      nudged = el;
      el.scrollIntoView({ block: 'center' });
      if (inSight(el)) return el;
    }
  }
  return null;
}

/** The thing itself, or the button in it. */
const press = (el: Element) => (el.matches('button, a') ? el : (el.querySelector('button, [role="button"], canvas') ?? el)).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Showing {
  tip: Tip;
  words: TipWords;
  tour: boolean;
  seen: () => void;
  done: () => void;
}
interface Ring {
  x: number;
  y: number;
  w: number;
  h: number;
  round: boolean;
}

export function Tips() {
  const [showing, setShowing] = useState<Showing | null>(null);
  const [step, setStep] = useState(0);
  // Where the thing is; 'none' for a pop-up about nothing on the page; null while it is out of sight.
  const [ring, setRing] = useState<Ring | 'none' | null>(null);
  const [off, setOff] = useState(false); // "Turn off tips" was pressed: a word on turning them back on
  const now = useRef<{ showing: Showing | null; ring: typeof ring; el: Element | null; patience: number; since: number }>({ showing: null, ring: null, el: null, patience: FIND_MS, since: 0 });
  now.current.ring = ring;
  const nextRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const place = useCallback((el: Element) => {
    const r = el.getBoundingClientRect();
    const n = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), round: getComputedStyle(el).borderRadius.startsWith('50%') || (el.classList.contains('rounded-full') && Math.abs(r.width - r.height) < 2) };
    setRing((o) => (o && o !== 'none' && o.x === n.x && o.y === n.y && o.w === n.w && o.h === n.h ? o : n));
  }, []);

  const end = useCallback(() => {
    const s = now.current.showing;
    now.current.showing = null;
    setShowing(null);
    setRing(null);
    setOff(false);
    if ((document.activeElement as HTMLElement | null)?.closest('[data-tips]')) opener.current?.focus({ preventScroll: true });
    opener.current = null;
    s?.done();
  }, []);

  const go = useCallback((i: number, patience = FIND_MS) => {
    now.current.el = null;
    now.current.patience = patience;
    now.current.since = performance.now();
    setRing(null);
    setStep(i);
  }, []);

  useEffect(() => {
    setPresenter({
      show: (tip, words, onSeen, tour = false) => {
        const n = now.current;
        // One at a time. One waiting out of sight gives way, unless it has only just moved on to its next step, on a page
        // still coming in. The first day's gives way only to a session's.
        if (n.showing) {
          if (n.ring || performance.now() - n.since < SETTLE_MS || (n.showing.tour && !tip.session)) return Promise.resolve();
          end();
        }
        return new Promise<void>((done) => {
          let first = true;
          n.showing = { tip, words, tour, done, seen: () => first && ((first = false), onSeen()) };
          opener.current = document.activeElement as HTMLElement | null;
          go(0);
          setShowing(n.showing);
        });
      },
      walk: async (names) => {
        for (const name of names) {
          let el: Element | null = null;
          for (let t = 0; t < FIND_MS && !(el = find(name)); t += POLL_MS) await wait(POLL_MS);
          if (!el) break;
          await wait(250); // a page sliding in settles first
          place(el);
          await wait(500);
          setRing(null);
          press(el);
        }
        setRing(null);
      },
    });
    return () => setPresenter(null);
  }, [end, go, place]);

  // Follows the thing about the page, and notices when it goes.
  useEffect(() => {
    if (!showing || off) return;
    const { tip, tour } = showing;
    const { at, via } = tip.steps[step];
    const words = (t: string) => t.replace(/\{(\w+)\}/g, (_, k) => String(showing.words[k] ?? ''));
    let missing = 0;
    let found = false;
    let pressed = false;
    const tick = () => {
      if (!at) {
        // About nothing on the page: shown over the page it belongs to (always Home).
        if (find('jump-in')) {
          found = true;
          setRing('none');
          return showing.seen();
        }
      } else {
        const el = now.current.el?.isConnected && inSight(now.current.el) ? now.current.el : find(words(at));
        if (el) {
          now.current.el = el;
          missing = 0;
          found = true;
          place(el);
          return showing.seen();
        }
        const button = via && missing > 150 && !pressed && !now.current.ring && (find(via) as HTMLElement | null);
        if (button) {
          pressed = true;
          button.click();
        }
      }
      missing += POLL_MS;
      const next = tip.steps[step + 1];
      if (found && next?.at && next.page !== tip.steps[step].page && find(words(next.at))) return go(step + 1);
      if (missing > 200) setRing(null);
      if (!tour && missing > (found ? GONE_MS : now.current.patience)) end();
    };
    const timer = setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, [showing, step, off, end, go, place]);

  // Pressing the thing itself counts as Next. And whatever has a name is noted as used, so nobody is told about it later.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element;
      const named = e.isTrusted && el.closest?.<HTMLElement>('[data-tip]');
      if (named) markUsed(named.dataset.tip!);
      const { showing: s, el: at } = now.current;
      if (!s || !e.isTrusted || !at?.contains(el)) return;
      const steps = s.tip.steps;
      setStep((i) => {
        if (i === steps.length - 1) queueMicrotask(end);
        else {
          now.current.el = null;
          now.current.since = performance.now();
          now.current.patience = steps[i + 1].page === steps[i].page ? RETURN_MS : FIND_MS;
          setRing(null);
          return i + 1;
        }
        return i;
      });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [end]);

  useEffect(() => {
    if (!showing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !now.current.ring) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      end();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showing, end]);

  const brief = !!ring && !!showing?.tip.session;
  useEffect(() => {
    if (!brief) return;
    const timer = setTimeout(end, SESSION_MS);
    return () => clearTimeout(timer);
  }, [brief, step, end]);

  // The keyboard's place moves to the bubble, unless they are typing.
  const visible = !!showing && !!ring;
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      if (!document.activeElement?.matches('input, textarea')) nextRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => clearTimeout(timer);
  }, [visible, step]);

  if (!ring && !off) return null;

  const box = ring && ring !== 'none' ? ring : null;
  const glow = box ? '0 0 0 3px rgba(255,222,150,.9), 0 0 24px 8px rgba(255,222,150,.55), ' : '';
  const spot = (
    <div
      className="absolute transition-[left,top,width,height] duration-200 motion-safe:animate-[fade_.15s_both] motion-reduce:transition-none"
      style={{
        ...(box ? { left: box.x - 6, top: box.y - 6, width: box.w + 12, height: box.h + 12 } : { left: '50%', top: '40%', width: 0, height: 0 }),
        borderRadius: box?.round ? '50%' : 18,
        boxShadow: `${glow}0 0 0 200vmax rgba(24,28,40,.2)`,
      }}
    />
  );
  if (!showing) return <div data-tips className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden>{spot}</div>;

  const { tip, tour } = showing;
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (_, k) => String(showing.words[k] ?? ''));
  const { says, page } = tip.steps[step];
  const next = tip.steps[step + 1];
  const onNext = () => {
    if (!next) return end();
    const el = now.current.el as HTMLElement | null;
    go(step + 1);
    // To another page: press what leads there. Home is reached by Back, which that step presses itself.
    if (next.page !== page && next.page !== 'home' && el) press(el);
  };
  const turnOff = () => {
    saveTips({ off: true });
    setOff(true);
    setTimeout(end, 3200);
  };

  // Under the thing if there is room, else over it, else at the bottom of the screen.
  const left = box ? Math.max(12, Math.min(innerWidth - BUBBLE - 12, box.x + box.w / 2 - BUBBLE / 2)) : (innerWidth - BUBBLE) / 2;
  const under = !!box && box.y + box.h + GAP + ROOM < innerHeight;
  const above = !!box && !under && box.y - GAP - ROOM > 0;
  const at = !box ? { top: '40%' } : under ? { top: box.y + box.h + GAP } : above ? { bottom: innerHeight - box.y + GAP } : { bottom: 16 };
  const tail = box ? Math.max(24, Math.min(BUBBLE - 24, box.x + box.w / 2 - left)) : 0;

  return (
    <div data-tips className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {spot}
      <div
        key={`${step}-${off}`}
        role="dialog"
        aria-label={fill(tip.why)}
        className="pointer-events-auto absolute rounded-2xl bg-white px-4 py-3.5 text-[15px] leading-normal text-ink shadow-[0_6px_24px_rgba(0,0,0,.18)] motion-safe:animate-[rise_.16s_.04s_both]"
        style={{ width: BUBBLE, left, ...at }}
      >
        {(under || above) && <span aria-hidden className={`absolute h-4 w-4 -translate-x-1/2 rotate-45 bg-white ${under ? '-top-1.5' : '-bottom-1.5'}`} style={{ left: tail }} />}
        {off ? (
          <p role="status">Tips are off. Turn them back on in Settings.</p>
        ) : (
          <>
            <button onClick={end} aria-label="Close" className="absolute right-1.5 top-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted">
              <X size={16} strokeWidth={2.25} aria-hidden />
            </button>
            <h2 className="mb-1 mr-7 text-[13px] font-semibold text-accent">{fill(tip.why)}</h2>
            <p>{fill(says)}</p>
            <div className="mt-2.5 flex items-center justify-between text-sm">
              {tour ? (
                <span className="text-muted">{step + 1} / {tip.steps.length}</span>
              ) : (
                <button onClick={turnOff} className="-ml-1 cursor-pointer border-0 bg-transparent px-1 py-1.5 text-muted">
                  Turn off tips
                </button>
              )}
              <button ref={nextRef} onClick={onNext} className="cursor-pointer rounded-full border-0 bg-accent px-4 py-1.5 font-semibold text-white">
                {!next ? (tour ? 'Done' : 'Got it') : next.page === page ? 'Next' : 'Show me'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
