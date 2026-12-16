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
}: {
  progress: ProgressState;
  size: number | string;
  /** Called after the window spins towards you. */
  onOpen?: () => void;
}) {
  const plate = lowestMedal(progress, range(1, TOTAL));
  const learned = range(1, TOTAL).filter((id) => questionMark(progress, id) !== 'new').length;

  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!onOpen) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onOpen();
    e.currentTarget.animate(
      [{ transform: 'none' }, { transform: 'rotate(160deg) scale(3.2)', offset: 0.7 }, { transform: 'rotate(220deg) scale(4.4)', opacity: 0 }],
      { duration: 1000, easing: 'cubic-bezier(.55,0,.25,1)', fill: 'forwards' }
    );
    setTimeout(onOpen, 600);
  };

  return (
    <button
      onClick={open}
      disabled={!onOpen}
      aria-label={`Your window: ${learned} of ${TOTAL} questions learned`}
      className="relative z-10 cursor-pointer overflow-hidden rounded-full border-0 bg-gradient-to-b from-[#9fb6cc] to-[#e2e9f0] p-0 disabled:cursor-default"
      style={{ width: size, height: size }}
    >
      {/* Weather behind the glass: clouds drift past, seen most through panes not yet coloured. */}
      <span aria-hidden className="window-cloud" style={{ top: '18%', width: '45%', animationDuration: '48s', animationDelay: '-10s' }} />
      <span aria-hidden className="window-cloud" style={{ top: '48%', width: '60%', animationDuration: '70s', animationDelay: '-45s' }} />
      <span aria-hidden className="window-cloud" style={{ top: '72%', width: '38%', animationDuration: '56s', animationDelay: '-30s' }} />
      <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full" aria-hidden>
        <g style={{ filter: 'brightness(.9) saturate(.85)' }}>
          {CATEGORIES.map((c) => {
            const low = lowestMedal(progress, range(c.from, c.to));
            return (
              <path
                key={c.id}
                d={sector(21, 60, (c.from - 1) * STEP, c.to * STEP)}
                className={FILL[low ?? 'new']}
                fillOpacity={low ? 0.8 : 0.07}
                {...lead}
                strokeWidth={0.9}
              />
            );
          })}
          {range(1, TOTAL).map((id) => {
            const m = questionMark(progress, id);
            return (
              <path
                key={id}
                d={sector(64, 96, (id - 1) * STEP, id * STEP)}
                className={FILL[m]}
                fillOpacity={m === 'new' ? 0.07 : 0.82}
                {...lead}
                strokeWidth={0.55}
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
            <circle r={20} fill={`url(#plate-${plate})`} {...lead} strokeWidth={0.8} />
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
          <circle r={20} className="fill-white" fillOpacity={0.07} {...lead} strokeWidth={0.8} />
        )}
      </svg>
    </button>
  );
}
