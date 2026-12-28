'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Search, X } from 'lucide-react';
import { FisherPanel, PhrasedAnswer } from './Fisher';
import { Tap } from './Tap';
import { hasFisher, type FisherText } from '@/lib/fisher';
import { getAllQuestions } from '@/lib/progressStore';
import { QUESTION_SETS } from '@/lib/questionSets';
import { startFromButton } from '@/lib/startFromButton';
import { useBackLayer } from '@/lib/useBackLayer';
import {
  GAP,
  PAD_TOP,
  PAD_X,
  between,
  boxAt,
  easeOut,
  layout,
  mix,
  outlinePath,
  settle,
  smooth,
  stretch,
  zoomAbout,
  type Cam,
} from '@/lib/gridCamera';

const questions = getAllQuestions();

// Each category has a thin outline round it and its name on the line (design/catechism/categories.html).
const CATEGORIES = QUESTION_SETS.filter((s) => s.level === 2);
const categoryOf = (id: number) => CATEGORIES.findIndex((c) => id >= c.from && id <= c.to);
/** Neighbouring categories alternate between a near-white and a mid tint of the accent blue. */
const shade = (id: number) => (categoryOf(id) % 2 ? 'hsl(214 52% 76%)' : 'hsl(214 52% 94%)');

const TAP_ZOOM = 3.6;
// Zoomed in, a box is at most this wide, so a wide screen shows several questions across, not two huge ones.
const TAP_BOX = 200;
const tapZoom = (g: { cw: number }) => Math.min(TAP_ZOOM, TAP_BOX / g.cw);
const OPEN_TOP = 70; // the open question's box starts under the title
const OPEN_FOOT = 175; // and ends above "Tap to zoom out" and Start
const OPEN_FOOT_WIDE = 110; // on a wide screen there is no "Click to zoom out" under an open question, just Start
const FULL: Cam = { x: 0, y: 0, s: 1, p: 0 };

/** Marks every match of `term` in `text`. */
function highlight(text: string, term: string): ReactNode {
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
  return parts.map((p, i) => (i % 2 ? <mark key={i} className="bg-accent-soft text-inherit">{p}</mark> : p));
}

/**
 * The full catechism as a zoomable grid of numbered boxes (design/catechism/grid.html).
 *
 * React draws the page; the movement doesn't go through React. One camera
 * (lib/gridCamera.ts) holds the grid's move, zoom and how far an open question
 * has grown. Drags, pinches and animations change the camera and `paint()`
 * writes it straight to the page each frame. CSS reads the zoom from `--z`
 * (0 at full size, 1 zoomed in) to turn the big number into the small one in
 * front of the question.
 */
export function CatechismScreen({
  onBack,
  onStart,
  onOpenDetails,
  openAt,
}: {
  onBack: () => void;
  /** Given where Start folded to (lib/startFromButton.ts); nothing under reduced motion. */
  onStart: (id: number, from?: DOMRect) => void;
  onOpenDetails: (id: number) => void;
  /** Opens at this question, and ‹ goes straight back to the page it came from. */
  openAt?: number;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [open, setOpen] = useState<number | null>(null); // the question Start is for
  const openNow = useRef(open);
  openNow.current = open;
  // The question to open again once a new size is laid out, such as when the phone's keyboard closes.
  const reopen = useRef<number | null>(null);
  const [detail, setDetail] = useState<{ id: number; h: number } | null>(null); // the box drawn open
  const [search, setSearch] = useState<string | null>(null);
  // Hide answer: stays on through Next and Previous, so the page works as a flash card, until turned off or the page is left.
  const [hide, setHide] = useState(false);
  // The proof texts load with this page, not with the app, as they are a third of its download.
  const [scripture, setScripture] = useState<Record<string, string[][]>>({});
  useEffect(() => {
    import('@/lib/scripture.json').then((m) => setScripture(m.default as Record<string, string[][]>));
  }, []);

  // Fisher's Catechism, shown for one question in place of its references: on a phrase of the answer, or all of it (null).
  const [fisher, setFisher] = useState<{ id: number; phrase: string | null } | null>(null);
  // Far larger than the rest of the page's text, so it is fetched when first asked for.
  const [fisherText, setFisherText] = useState<FisherText | 'failed' | null>(null);
  const showFisher = (id: number, phrase: string | null) => {
    setFisher({ id, phrase });
    if (fisherText && fisherText !== 'failed') return;
    setFisherText(null);
    import('@/lib/fishersCatechism.json').then(
      (m) => setFisherText(m.default as unknown as FisherText),
      () => setFisherText('failed')
    );
  };

  const cam = useRef<Cam>(FULL);
  const frame = useRef(0);
  const finish = useRef<(() => void) | undefined>(undefined); // the running animation's `done`
  const zoomedNow = useRef(false);
  const detailNow = useRef(detail);
  detailNow.current = detail;
  // The question being left for the next or previous one, kept drawn until the move ends.
  // `keep`: in the same row it stays open and slides away; in another row it closes as the new one opens.
  const [leaving, setLeaving] = useState<{ id: number; h: number; keep: boolean } | null>(null);
  const leavingNow = useRef(leaving);
  leavingNow.current = leaving;

  const g = useMemo(() => size && layout(questions.length, size.w, size.h), [size]);
  const gNow = useRef(g);
  gNow.current = g;
  // The grid is laid out at the size an open question is seen at, and scaled down from there. Text laid out
  // small and scaled up gets uneven line spacing (the browser rounds each line's position at the small size).
  const F = g ? g.gw / g.cw : 1;

  /** Writes the camera to the page. */
  const paint = () => {
    const grid = gridRef.current;
    const stage = stageRef.current;
    if (!grid || !stage || !g) return;
    const { x, y, s, p } = cam.current;
    grid.style.transform = `translate(${x}px,${y}px) scale(${s / F})`;
    // The big number gives way to the question over the first part of the way to a tap's zoom.
    const k = (tapZoom(g) - 1) / 2.6;
    grid.style.setProperty('--z', String(smooth(1 + 0.3 * k, 1 + 1.6 * k, s)));
    grid.style.setProperty('--line', String(F / s)); // the outlines stay 1px wide at any zoom
    const d = detailNow.current;
    const l = leavingNow.current;
    // The outlines fade while a question is open, as the rows round it move apart.
    grid.style.setProperty('--open', String(Math.max(d ? p : 0, l ? (l.keep ? 1 : 1 - p) : 0)));
    const box = d && (grid.children[d.id - 1] as HTMLElement | undefined);
    if (d && box) {
      box.style.height = `${mix(g.ch, d.h, p) * F}px`;
      box.style.setProperty('--p', String(p));
    }
    const lbox = l && (grid.children[l.id - 1] as HTMLElement | undefined);
    if (l && lbox) {
      const lp = l.keep ? 1 : 1 - p;
      lbox.style.height = `${mix(g.ch, l.h, lp) * F}px`;
      lbox.style.setProperty('--p', String(lp));
    }
    const z = s > 1.02;
    if (z !== zoomedNow.current) setZoomed((zoomedNow.current = z));
  };

  /** Moves the camera to `to` over `ms`, then calls `done`. A finger on the page stops it. */
  const animate = (to: Partial<Cam>, ms: number, ease = easeOut, done?: () => void) => {
    cancelAnimationFrame(frame.current);
    finish.current = done;
    if (!size) return;
    const from = cam.current;
    const target = { ...from, ...to };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      cam.current = between(from, target, ease(t), size.w, size.h);
      paint();
      if (t < 1) frame.current = requestAnimationFrame(step);
      else {
        finish.current = undefined;
        done?.();
      }
    };
    frame.current = requestAnimationFrame(step);
  };

  // Measure before the first paint so the boxes are drawn once, in place.
  useLayoutEffect(() => {
    const measure = () => {
      const el = stageRef.current!;
      reopen.current = openNow.current ?? reopen.current;
      cancelAnimationFrame(frame.current);
      finish.current = undefined;
      cam.current = FULL; // centred once the grid is laid out
      setDetail(null);
      setLeaving(null);
      setOpen(null);
      setSize({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    addEventListener('resize', measure);
    return () => {
      removeEventListener('resize', measure);
      cancelAnimationFrame(frame.current);
    };
  }, []);
  // A new size closes every box, including one paint() left open mid-move.
  useLayoutEffect(() => {
    if (!g || !size) return;
    // A grid narrower than the page (square boxes on a wide screen) sits in the middle.
    if (!openNow.current) cam.current = settle(g, size.w, size.h, FULL);
    for (const box of gridRef.current?.querySelectorAll('.sq') ?? []) {
      (box as HTMLElement).style.removeProperty('--p');
      (box as HTMLElement).style.height = `${g.ch * F}px`;
    }
    paint();
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const id = reopen.current ?? openAt;
    reopen.current = null;
    if (g && id) openQ(id);
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Stops the animation where it is, still doing what it would have done at the end (a closing box closes). */
  const stop = () => {
    cancelAnimationFrame(frame.current);
    const done = finish.current;
    finish.current = undefined;
    done?.();
  };

  const boxEl = (id: number) => gridRef.current?.children[id - 1] as HTMLElement | undefined;
  const quiet = (id: number) => boxEl(id)?.style.setProperty('--q', '0');

  const resetBox = (id: number) => {
    const box = boxEl(id);
    box?.style.removeProperty('--p');
    box?.style.removeProperty('--q');
    if (box && g) box.style.height = `${g.ch * F}px`;
  };

  /** Closes at once the box a move left behind, if the move was cut short. */
  const dropLeaving = () => {
    const l = leavingNow.current;
    if (!l) return;
    resetBox(l.id);
    leavingNow.current = null;
    setLeaving(null);
  };

  /** Grows box `id` until it fills the page, the rows around it pushed outwards. From another open question, that one closes as this one opens. */
  const openQ = (id: number) => {
    if (!size || !g) return;
    dropLeaving();
    const old = detailNow.current;
    const s = F; // the box fills the page's width, less the usual margin
    const { left, top } = boxAt(g, id);
    const to = { s, x: size.w / 2 - PAD_X - (left + g.cw / 2) * s, y: OPEN_TOP - PAD_TOP - top * s, p: 1 };
    const d = { id, h: (size.h - OPEN_TOP - (size.w >= 1024 ? OPEN_FOOT_WIDE : OPEN_FOOT)) / s };
    let ms = 650;
    if (old && old.id !== id) {
      // From one open question to another, neither box shows its number or short wording as it opens or closes.
      quiet(id);
      quiet(old.id);
      const row = (n: number) => Math.floor((n - 1) / g.cols);
      if (row(old.id) !== row(id) && (old.id - id) % g.cols !== 0) {
        // To another row and column (Next from the end of a row): sliding there would cross the whole grid,
        // so the old box closes at once and the new one rises a little into place as it opens.
        resetBox(old.id);
        cam.current = { ...to, y: to.y + Math.sign(id - old.id) * 40, p: 0.5 };
        ms = 350;
      } else {
        const l = { ...old, keep: row(old.id) === row(id) };
        leavingNow.current = l;
        setLeaving(l);
        cam.current = { ...cam.current, p: 0 };
      }
    }
    detailNow.current = d;
    setDetail(d);
    setOpen(id);
    animate(to, ms, easeOut, dropLeaving);
  };

  // One step back: open question → zoomed grid → whole grid → Home.
  const back = () => {
    if (!size || !g) return;
    dropLeaving();
    const d = detailNow.current;
    if (open !== null && d) {
      setOpen(null);
      boxEl(d.id)?.style.removeProperty('--q'); // closing back to the grid, its number and wording come back
      const { left, top } = boxAt(g, d.id);
      const s = tapZoom(g);
      const to = settle(g, size.w, size.h, {
        s,
        p: 0,
        x: size.w / 2 - PAD_X - (left + g.cw / 2) * s,
        y: size.h / 2 - PAD_TOP - (top + g.ch / 2) * s,
      });
      animate(to, 550, easeOut, () => {
        resetBox(d.id);
        detailNow.current = null;
        setDetail(null);
        cam.current = { ...cam.current, p: 0 };
      });
    } else if (zoomedNow.current) animate(settle(g, size.w, size.h, FULL), 500);
    else onBack();
  };
  // The phone's back closes an open question, as Back does. Opened from another page, back closes the whole page.
  useBackLayer(open !== null && !openAt, back);
  // On a computer, the arrow keys move to the previous or next question, as a sideways swipe does.
  const step = useRef((_: number) => {});
  // With nothing open, the first key opens question 1.
  step.current = (d: number) =>
    open === null ? openQ(1) : d !== 0 && open + d >= 1 && open + d <= questions.length && openQ(open + d);
  // ← and → move one question, ↑ and ↓ one row of the grid (Enter, with nothing open, opens question 1); / opens search; Space hides the answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea')) return;
      // On a phrase of the answer, or in Fisher's Catechism, these keys press what has the focus.
      if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement).closest?.('[role=button], [data-fisher]')) return;
      const cols = gNow.current?.cols ?? 1;
      if (e.key === 'ArrowLeft') step.current(-1);
      else if (e.key === 'ArrowRight') step.current(1);
      else if (e.key === 'ArrowUp') step.current(-cols);
      else if (e.key === 'ArrowDown') step.current(cols);
      else if (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button')) step.current(0);
      else if (e.key === '/') setSearch('');
      // Space hides or shows the answer of the open question (and doesn't also press a focused button).
      else if (e.key === ' ' && openNow.current !== null) setHide((h) => !h);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // --- fingers -------------------------------------------------------------

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    start: Cam;
    mx: number;
    my: number;
    dist: number;
    moved: boolean;
    multi: boolean;
    vx: number;
    vy: number;
    lx: number;
    ly: number;
    lt: number;
  } | null>(null);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  /** The middle of the fingers and how far apart the first two are. */
  const spread = () => {
    const ps = [...fingers.current.values()];
    const x = ps.reduce((a, p) => a + p.x, 0) / ps.length;
    const y = ps.reduce((a, p) => a + p.y, 0) / ps.length;
    return { x, y, dist: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0 };
  };
  /** (Re)starts the gesture from the camera as it is: when a finger lands or lifts. */
  const begin = () => {
    const { x, y, dist } = spread();
    const was = gesture.current;
    gesture.current = {
      start: cam.current,
      mx: x,
      my: y,
      dist,
      moved: was?.moved ?? false,
      multi: (was?.multi ?? false) || fingers.current.size > 1,
      vx: 0,
      vy: 0,
      lx: x,
      ly: y,
      lt: performance.now(),
    };
  };

  const swipe = useRef<{ x: number; y: number } | null>(null);

  const onPointerDown = (e: PointerEvent) => {
    if (open !== null) {
      // An open question scrolls up and down; a sideways swipe moves to the next or previous one.
      swipe.current = e.isPrimary ? local(e) : null;
      return;
    }
    stop(); // catch the grid mid-glide
    if (e.isPrimary) {
      fingers.current.clear(); // the first finger down means no others are
      gesture.current = null;
    }
    fingers.current.set(e.pointerId, local(e));
    begin();
  };

  const onPointerMove = (e: PointerEvent) => {
    const gs = gesture.current;
    if (!gs || !size || !g || !fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, local(e));
    const { x, y, dist } = spread();
    if (!gs.moved && !gs.multi && Math.hypot(x - gs.mx, y - gs.my) < 6) return;
    gs.moved = true;
    const now = performance.now();
    const dt = Math.max(8, now - gs.lt);
    gs.vx = mix(gs.vx, (x - gs.lx) / dt, 0.6);
    gs.vy = mix(gs.vy, (y - gs.ly) / dt, 0.6);
    gs.lx = x;
    gs.ly = y;
    gs.lt = now;
    cam.current = stretch(g, size.w, size.h, gs.start, gs.mx, gs.my, x, y, gs.dist && dist ? dist / gs.dist : 1);
    paint();
  };

  const swiped = useRef(false);
  const onPointerUp = (e: PointerEvent) => {
    const sw = swipe.current;
    swipe.current = null;
    swiped.current = false;
    if (open !== null && sw && e.type === 'pointerup') {
      const { x, y } = local(e);
      const dx = x - sw.x;
      swiped.current = Math.hypot(dx, y - sw.y) > 10; // a mouse drag still clicks: not a tap on the open question
      const to = open + (dx < 0 ? 1 : -1);
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(y - sw.y) && to >= 1 && to <= questions.length) openQ(to);
      return;
    }
    if (!fingers.current.delete(e.pointerId)) return;
    if (fingers.current.size > 0) return begin();
    const gs = gesture.current;
    gesture.current = null;
    if (!gs || !size || !g) return;
    if (!gs.moved && !gs.multi) {
      if (e.type === 'pointerup') tap(e);
      return;
    }
    // Glide on a little in the direction of the flick, then spring back inside the edges.
    const glide = performance.now() - gs.lt < 60 ? 220 : 0;
    const c = cam.current;
    animate(settle(g, size.w, size.h, { ...c, x: c.x + gs.vx * glide, y: c.y + gs.vy * glide }), 500);
  };

  const tap = (e: PointerEvent) => {
    if (!size || !g) return;
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-cat]');
    if (name) {
      // Zoom onto the category, its first question near the top left.
      const { left, top } = boxAt(g, CATEGORIES[Number(name.dataset.cat)].from);
      const s = tapZoom(g);
      animate(settle(g, size.w, size.h, { s, p: 0, x: 12 - PAD_X - left * s, y: OPEN_TOP + 30 - PAD_TOP - top * s }), 500);
      return;
    }
    if (!zoomedNow.current) {
      // Zoom in, bringing the spot tapped to the middle of the page.
      const { x, y } = local(e);
      const c = cam.current;
      const s = tapZoom(g);
      const gx = (x - PAD_X - c.x) / c.s;
      const gy = (y - PAD_TOP - c.y) / c.s;
      animate(settle(g, size.w, size.h, { s, p: 0, x: size.w / 2 - PAD_X - gx * s, y: size.h / 2 - PAD_TOP - gy * s }), 500);
      return;
    }
    const box = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
    if (!box) return;
    openedAt.current = performance.now();
    openQ(Number(box.dataset.id));
  };

  // On a phone the tap's click comes after the box has opened, and lands on whatever button is now under the finger.
  const openedAt = useRef(0);
  const swallowTapClick = (e: MouseEvent) => {
    if (performance.now() - openedAt.current > 500) return;
    openedAt.current = 0;
    e.stopPropagation();
    e.preventDefault();
  };

  // The wheel zooms the whole grid in; once zoomed in it moves the grid, as a page scrolls. Ctrl and the
  // wheel (or a trackpad pinch, which arrives as one) always zoom.
  const onWheel = (e: WheelEvent) => {
    if (open !== null || !size || !g) return;
    stop();
    const c = cam.current;
    if (e.ctrlKey || !zoomedNow.current) {
      const { x, y } = local(e);
      cam.current = settle(g, size.w, size.h, zoomAbout(c, x, y, c.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))));
    } else cam.current = settle(g, size.w, size.h, { ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
    paint();
  };

  // --- page ----------------------------------------------------------------

  const term = search?.trim().toLowerCase() ?? '';
  const hits = term
    ? questions.filter((q) => String(q.id) === term || `${q.question} ${q.answer}`.toLowerCase().includes(term)).slice(0, 40)
    : [];
  const u = g ? (g.cw * F) / 36 : 1; // text and corners are sized for a 36px-wide box
  const lines = g ? Math.max(1, Math.floor(((g.ch * F) / u - 8) / (3.5 * 1.25))) : 1;

  return (
    // Clear of the notch when the phone is on its side.
    <div className="fixed inset-y-0 left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] overflow-hidden bg-page">
      <div
        ref={stageRef}
        className={`absolute inset-0 select-none overflow-hidden ${open !== null ? 'touch-pan-y' : 'touch-none'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onClickCapture={swallowTapClick}
      >
        {g && (
          <div
            ref={gridRef}
            className="cat-grid"
            style={
              {
                left: PAD_X,
                top: PAD_TOP,
                gridTemplateColumns: `repeat(${g.cols}, ${g.cw * F}px)`,
                gap: GAP * F,
                '--u': `${u}px`,
                // Category names keep to a phone's size: on a wide screen's bigger boxes they would outgrow the gap.
                '--nu': `${Math.min(u, 1.4 * F)}px`,
                '--lines': lines,
              } as CSSProperties
            }
          >
            {questions.map((q) => {
              const refs = scripture[q.id] ?? [];
              const explained = fisher?.id === q.id ? fisher : null;
              const shown = detail?.id === q.id || leaving?.id === q.id;
              return (
                <div key={q.id} data-id={q.id} className="sq" style={{ height: g.ch * F, '--bg': shade(q.id) } as CSSProperties}>
                  <span className="n">
                    {q.id}
                    <span className="dot">.</span>
                  </span>
                  <span className="t">
                    <span className="ghost">{q.id}.</span> {q.question}
                  </span>
                  {shown && (
                    <div className="nav">
                      {q.id > 1 ? (
                        <button onClick={() => openQ(q.id - 1)}>
                          <ChevronLeft size={16} aria-hidden />
                          Previous
                        </button>
                      ) : (
                        <span />
                      )}
                      {/* Hide answer, between Previous and Next: the page works as a flash card. */}
                      <button onClick={() => setHide(!hide)} aria-pressed={hide} className="flip">
                        {hide ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
                        {hide ? 'Show answer' : 'Hide answer'}
                      </button>
                      {q.id < questions.length ? (
                        <button onClick={() => openQ(q.id + 1)}>
                          <ChevronRight size={16} aria-hidden />
                          Next
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  )}
                  {shown && (
                    // On a wide screen the proof texts sit in a second column beside the answer.
                    // A tap anywhere on the question, answer or references hides the answer, or shows it again (not a swipe, nor a tap on a button, a phrase or Fisher).
                    <div
                      className="d cursor-pointer text-ink"
                      onClick={(e) => {
                        if (!swiped.current && !(e.target as HTMLElement).closest('button, [role=button], [data-fisher]')) setHide((h) => !h);
                      }}
                    >
                      <div className="mb-[0.9em] text-[1.3em] font-semibold leading-[1.3] lg:mb-[0.6em] lg:text-[clamp(38px,3.8vw,62px)] lg:leading-[1.12] lg:tracking-[-0.02em]">
                        <span className="text-accent">{q.id}.</span> {q.question}
                      </div>
                      <div className={`relative ${hide ? 'hid' : ''}`}>
                        <div className="shut" aria-hidden={!hide}>
                          <span className="lg:text-[17px]">
                            <Tap /> to reveal
                          </span>
                        </div>
                        <div className="leading-[1.55] lg:text-[clamp(26px,2.5vw,40px)] lg:leading-[1.4]">
                          <PhrasedAnswer
                            id={q.id}
                            answer={q.answer}
                            picked={explained?.phrase ?? null}
                            hidden={hide}
                            onPick={(phrase) => {
                              if (swiped.current) return;
                              if (explained?.phrase === phrase) setFisher(null);
                              else showFisher(q.id, phrase);
                            }}
                          />
                        </div>
                        {explained && (
                          <FisherPanel
                            id={q.id}
                            phrase={explained.phrase}
                            questions={fisherText && fisherText !== 'failed' ? fisherText[q.id] : undefined}
                            failed={fisherText === 'failed'}
                            hidden={hide}
                            onAll={() => showFisher(q.id, null)}
                            onClose={() => setFisher(null)}
                          />
                        )}
                        {!explained && refs.length > 0 && (
                          <div className="mt-[1.5em] lg:mt-[1.6em] lg:grid lg:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-x-10 lg:gap-y-3 lg:border-t lg:border-black/10 lg:pt-6 lg:[&_.text-muted]:text-[#555]">
                            {refs.map(([ref, verse]) => (
                              <div key={ref} className="py-[0.35em] text-[0.82em] lg:text-[17px] lg:font-semibold">
                                {ref}
                                <span className="mt-[0.2em] block text-[0.95em] leading-[1.5] text-muted lg:text-[17px] lg:font-normal">{verse}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {!explained && hasFisher(q.id) && (
                          <button
                            onClick={(e) => {
                              e.currentTarget.closest('.d')?.scrollTo({ top: 0 });
                              showFisher(q.id, null);
                            }}
                            tabIndex={hide ? -1 : undefined}
                            className="mt-[1.2em] block cursor-pointer border-0 bg-transparent p-0 text-[0.9em] text-accent underline underline-offset-[3px] lg:mt-[1.6em] lg:text-[17px]"
                          >
                            Read Fisher&rsquo;s Catechism on this
                          </button>
                        )}
                        <button
                          onClick={() => onOpenDetails(q.id)}
                          tabIndex={hide ? -1 : undefined}
                          className="mt-[1.2em] cursor-pointer border-0 bg-transparent p-0 text-[0.9em] text-accent underline underline-offset-[3px] lg:mt-[1.6em] lg:text-[17px]"
                        >
                          See my answer history
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {/* After the questions, so grid.children[id - 1] is still question id. */}
            <svg className="cat-lines" width={g.gw * F} height={g.gh * F} aria-hidden>
              {CATEGORIES.map((c) => (
                <path key={c.id} d={outlinePath(g, c.from, c.to, 2, 5, F)} />
              ))}
            </svg>
            {CATEGORIES.map((c, i) => {
              // On the top edge of the first row, or of the step below it when that edge is longer.
              const s = c.from - 1, col = s % g.cols, row = Math.floor(s / g.cols);
              const onStep = Math.floor((c.to - 1) / g.cols) > row && col > g.cols - col;
              const left = onStep ? 0 : col * (g.cw + GAP);
              const top = (onStep ? row + 1 : row) * (g.ch + GAP) - 2;
              return (
                <span key={c.id} data-cat={i} className="cat-name" style={{ left: left * F, top: top * F }}>
                  {c.label}
                </span>
              );
            })}
          </div>
        )}
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-6 text-center text-sm text-muted transition-opacity duration-300 ${
            zoomed ? 'opacity-0' : ''
          }`}
        >
          <Tap /> to zoom in
        </div>
      </div>

      {/* The title sits over the grid, with a fade behind it. */}
      <div className="absolute inset-x-0 top-0 z-[15] flex items-center gap-2.5 bg-gradient-to-b from-page from-55% to-page/0 px-4 pb-[22px] pt-[18px]">
        <button onClick={openAt ? onBack : back} aria-label="Back" className="press-icon flex h-10 w-10 cursor-pointer items-center justify-center border-0 bg-transparent text-accent">
          <ChevronLeft size={26} strokeWidth={2.25} aria-hidden />
        </button>
        <h1 className="flex-1 text-xl font-semibold text-ink">Catechism Reference</h1>
        <button onClick={() => setSearch('')} aria-label="Search" className="press-icon flex h-10 w-10 cursor-pointer items-center justify-center border-0 bg-transparent text-accent">
          <Search size={22} strokeWidth={2.25} aria-hidden />
        </button>
      </div>

      {/* Tap the shaded bottom of the page to zoom out one step. Fixed, so on a wide screen the shade spans it. */}
      <button
        onClick={back}
        // On a wide screen, a button rather than a shaded band to tap, and none under an open question: Escape or Back closes it.
        className={`press-flat fixed inset-x-0 bottom-0 z-[7] flex h-[190px] cursor-pointer items-end justify-center border-0 bg-gradient-to-b from-black/0 to-black/60 to-70% text-[15px] font-medium text-white transition-[opacity,padding] duration-300 lg:inset-x-auto lg:left-1/2 lg:h-auto lg:-translate-x-1/2 lg:rounded-full lg:border lg:border-solid lg:border-line lg:bg-white lg:bg-none lg:px-5 lg:py-2.5 lg:text-ink lg:shadow-[0_4px_16px_rgba(0,0,0,.12)] ${
          zoomed ? '' : 'pointer-events-none opacity-0'
        } ${open !== null ? 'pb-[calc(100px+env(safe-area-inset-bottom))] lg:hidden' : 'pb-[calc(26px+env(safe-area-inset-bottom))] lg:bottom-6'}`}
      >
        <span>
          <Tap /> to zoom out
        </span>
      </button>

      {/* Start floats over the page, with no bar behind it. */}
      <div
        className={`absolute inset-x-0 bottom-0 z-[8] mx-auto max-w-[420px] px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] pt-3.5 transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
          open !== null ? '' : 'translate-y-[105%]'
        }`}
      >
        <button
          onClick={(e) => {
            const id = open;
            if (id !== null) void startFromButton(e.currentTarget).then((from) => from !== null && onStart(id, from));
          }}
          tabIndex={open !== null ? 0 : -1}
          aria-hidden={open === null}
          className="h-14 w-full cursor-pointer rounded-full border-0 bg-accent text-[17px] font-semibold text-white"
        >
          Start · Question {open}
        </button>
      </div>

      {/* Search: the grid stays in view; matches appear over a blurred grid once you type. */}
      {search !== null && (
        <div className="pointer-events-none absolute inset-0 z-40">
          <div className="pointer-events-auto relative z-[2] flex items-center gap-2.5 bg-page px-4 pb-2.5 pt-[18px] lg:px-[max(1rem,calc(50%-360px))]">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch(null);
                // Enter opens the first match.
                if (e.key === 'Enter' && hits[0]) {
                  setSearch(null);
                  openQ(hits[0].id);
                }
              }}
              placeholder="Search number, question or answer"
              className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-[17px] text-ink"
            />
            <button onClick={() => setSearch(null)} aria-label="Close search" className="press-icon flex h-10 w-10 cursor-pointer items-center justify-center border-0 bg-transparent text-accent">
              <X size={22} strokeWidth={2.25} aria-hidden />
            </button>
          </div>
          {term && (
            <div className="pointer-events-auto absolute inset-0 overflow-y-auto bg-page/60 pt-[70px] backdrop-blur-md lg:px-[max(0px,calc(50%-360px))]">
              {hits.map((q) => (
                <button
                  key={q.id}
                  onClick={() => {
                    setSearch(null);
                    openQ(q.id);
                  }}
                  className="press-tint block w-full cursor-pointer border-0 border-b border-line bg-transparent px-[18px] py-3 text-left text-[15px] leading-[1.4] text-ink"
                >
                  <small className="block text-[13px] text-muted">Question {q.id}</small>
                  {highlight(q.question, term)}
                  <small className="mt-1 block text-[13px] text-muted">{highlight(q.answer, term)}</small>
                </button>
              ))}
              {hits.length === 0 && <div className="px-[18px] py-3 text-[13px] text-muted">No matches</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
