'use client';

import { lowestMedal, questionMark, type Mark, type ProgressState } from '@/lib/progressStore';
import { QUESTION_SETS } from '@/lib/questionSets';
import type { Level } from '@/lib/scoring';

/**
 * The user's progress as a round stained-glass window (design/home/home-v2.html).
 * The outer ring has a pane per question, clockwise from the top, in its medal
 * colour; the petals are the nine categories and the centre the whole
 * catechism, each coloured in only once every question in it has a medal.
 *
 * ponytail: the flat wireframe window with a fixed grey day sky; the real window
 * (frame, lead, glass, weather) replaces it after its design session.
 */

const TOTAL = 107;
const CATEGORIES = QUESTION_SETS.filter((s) => s.level === 2);
const STEP = (2 * Math.PI) / TOTAL;

// Full class strings so Tailwind's content scanner keeps them.
const FILL: Record<Mark, string> = {
  new: 'fill-white',
  none: 'fill-level-none',
  bronze: 'fill-level-bronze',
  silver: 'fill-level-silver',
  gold: 'fill-level-gold',
};

// The centre plate for each lowest medal: highlight, shadow and a stand-in emblem.
const PLATE: Record<Exclude<Level, 'none'>, [string, string, string]> = {
  bronze: ['#c98a5a', '#7a4320', '🐅'],
  silver: ['#e6eef5', '#8ea4b8', '🐉'],
  gold: ['#f7dc7a', '#b8860b', '🦅'],
};

const pt = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
function sector(r0: number, r1: number, a0: number, a1: number) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(r1, a0)}A${r1} ${r1} 0 ${large} 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${pt(r0, a0)}Z`;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const lead = { stroke: '#2f2f2f' };
const frame = { fill: 'none', stroke: '#f4f4f2', strokeWidth: 4 };
const edge = { fill: 'none', stroke: '#2f2f2f', strokeWidth: 0.7 };

export function RoseWindow({
  progress,
  size,
  onOpen,
  selected,
  selectedSet,
  rotation = 0,
}: {
  progress: ProgressState;
  /** Pixels, or any CSS length. */
  size: number | string;
  /** Called when the window is tapped. Without it the window is for picking questions. */
  onOpen?: () => void;
  /** Questions to pick out; the rest of the glass dims while any are picked. */
  selected?: ReadonlySet<number>;
  /** A category id or 'all' (the centre) picked as a whole. */
  selectedSet?: string | null;
  /** Degrees, animated. */
  rotation?: number;
}) {
  const anySel = !!selected && selected.size > 0;
  // A picked pane or petal gets a dark outline and full colour; the rest dim.
  const pick = (on: boolean) =>
    on
      ? { stroke: '#111', strokeWidth: 1.6, fillOpacity: 1, style: { transition: 'opacity .2s' } }
      : { style: { transition: 'opacity .2s', opacity: anySel ? 0.35 : 1 } };
  const plate = lowestMedal(progress, range(1, TOTAL));
  const learned = range(1, TOTAL).filter((id) => questionMark(progress, id) !== 'new').length;

  const svg = (
      <svg
        viewBox="-100 -100 200 200"
        className="absolute inset-0 h-full w-full"
        style={{ transform: `rotate(${rotation}deg)`, transition: 'transform .7s cubic-bezier(.45,0,.2,1)' }}
        aria-hidden
      >
        <g style={{ filter: 'brightness(.9) saturate(.85)' }}>
          {CATEGORIES.map((c) => {
            const low = lowestMedal(progress, range(c.from, c.to));
            return (
              <path
                key={c.id}
                data-set={c.id}
                d={sector(21, 60, (c.from - 1) * STEP, c.to * STEP)}
                className={FILL[low ?? 'new']}
                fillOpacity={low ? 0.8 : 0.07}
                {...lead}
                strokeWidth={0.9}
                {...pick(selectedSet === c.id)}
              />
            );
          })}
          {range(1, TOTAL).map((id) => {
            const m = questionMark(progress, id);
            return (
              <path
                key={id}
                data-q={id}
                d={sector(64, 96, (id - 1) * STEP, id * STEP)}
                className={FILL[m]}
                fillOpacity={m === 'new' ? 0.07 : 0.82}
                {...lead}
                strokeWidth={0.55}
                {...pick(!!selected?.has(id))}
              />
            );
          })}
        </g>
        <circle r={62} {...frame} />
        <circle r={60} {...edge} />
        <circle r={64} {...edge} />
        <circle r={97.5} {...frame} />
        <circle r={95.5} {...edge} />
        <circle r={99.4} {...edge} />
        {plate && plate !== 'none' ? (
          <>
            <defs>
              <radialGradient id={`plate-${plate}`} cx="35%" cy="30%" r="80%">
                <stop offset="0" stopColor={PLATE[plate][0]} />
                <stop offset="1" stopColor={PLATE[plate][1]} />
              </radialGradient>
            </defs>
            <circle r={20} data-set="all" fill={`url(#plate-${plate})`} {...lead} strokeWidth={selectedSet === 'all' ? 2 : 0.8} />
            <circle r={17} fill="none" stroke={PLATE[plate][1]} strokeWidth={0.8} opacity={0.7} />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              y={1.5}
              fontSize={20}
              opacity={0.8}
              style={{ filter: 'grayscale(1) brightness(.5) contrast(1.6)' }}
            >
              {PLATE[plate][2]}
            </text>
          </>
        ) : (
          <circle
            r={20}
            data-set="all"
            className="fill-white"
            fillOpacity={0.07}
            {...lead}
            strokeWidth={selectedSet === 'all' ? 2 : 0.8}
          />
        )}
      </svg>
  );

  const label = `Your window: ${learned} of ${TOTAL} questions learned`;
  // Always the same element, so the window can move between Home and its page without being redrawn.
  return (
    <div
      role={onOpen ? 'button' : 'img'}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={label}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (onOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`relative z-10 overflow-hidden rounded-full bg-gradient-to-b from-[#9fb6cc] to-[#e2e9f0] ${
        onOpen ? 'press-glow cursor-pointer' : 'touch-none'
      }`}
      style={{ width: size, height: size }}
    >
      {/* Weather behind the glass: clouds drift past, seen most through panes not yet coloured. */}
      <span aria-hidden className="window-cloud" style={{ top: '18%', width: '45%', animationDuration: '48s', animationDelay: '-10s' }} />
      <span aria-hidden className="window-cloud" style={{ top: '48%', width: '60%', animationDuration: '70s', animationDelay: '-45s' }} />
      <span aria-hidden className="window-cloud" style={{ top: '72%', width: '38%', animationDuration: '56s', animationDelay: '-30s' }} />
      {svg}
    </div>
  );
}
