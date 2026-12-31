import { useMemo, useState } from 'react';
import { getMarkCounts, getTotalQuestions, MARK_LABELS, type ProgressState } from '@/lib/progressStore';
import { profileFigures } from '@/lib/profile';
import { setOnLeaderboard } from '@/lib/myProfile';
import { loadSessions } from '@/lib/sessionStore';
import { MARK_ORDER, MARK_STYLE } from './markStyles';
import { Toggle } from './SettingsSheet';
import { useMyProfile, UsernameRow, UsernameSheets } from './Username';

const TOTAL = getTotalQuestions();
export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/** "25 minutes" under an hour, then "31 hours". */
export function duration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours.toLocaleString()} ${plural(hours, 'hour')}` : `${minutes} ${plural(minutes, 'minute')}`;
}

function Tile({ value, of, label, full }: { value: string; of?: string; label: string; full?: boolean }) {
  return (
    <div className={`rounded-[14px] border border-line bg-card px-4 py-3.5 ${full ? 'col-span-2' : ''}`}>
      <p className="text-2xl font-semibold leading-tight text-ink">
        {value}{' '}
        {of && <span className="text-[13px] font-normal text-muted">{of}</span>}
      </p>
      <p className="mt-0.5 text-[13px] leading-snug text-muted">{label}</p>
    </div>
  );
}

/** Your own figures, under the window on its page (design/profile/profile.html). They leave the device only for someone on the leaderboard. */
export function ProfileTab({ progress, onJoined, onOpenSync }: { progress: ProgressState; onJoined: () => void; onOpenSync: () => void }) {
  const me = useMyProfile();
  const [sheet, setSheet] = useState<'name' | 'join' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Sessions are saved beside progress and change with it.
  const f = useMemo(() => profileFigures(progress, loadSessions()), [progress]);
  const counts = getMarkCounts(progress);
  return (
    <div className="pt-4">
      <UsernameRow me={me} onChoose={() => setSheet('name')} />
      <p className="text-[52px] font-semibold leading-none text-ink">
        {counts.gold} <span className="text-lg font-normal text-muted">of {TOTAL} at Gold</span>
      </p>
      {/* The line under it says the same in words. */}
      <div aria-hidden className="mb-1.5 mt-3 flex h-2.5 overflow-hidden rounded-full">
        {MARK_ORDER.map((m) => (
          <span key={m} className={MARK_STYLE[m].fill} style={{ width: `${(counts[m] / TOTAL) * 100}%` }} />
        ))}
      </div>
      <p className="mb-4 text-[13px] leading-snug text-muted">
        {counts.silver} Silver · {counts.bronze} Bronze · {counts.none} {MARK_LABELS.none.toLowerCase()} · {TOTAL - f.tried} {MARK_LABELS.new.toLowerCase()}
        {counts.new > TOTAL - f.tried && ` · ${counts.new - (TOTAL - f.tried)} gone clear`}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <Tile value={`${f.tried}`} of={`of ${TOTAL}`} label="questions tried" />
        <Tile value={f.answers.toLocaleString()} label={plural(f.answers, 'answer')} />
        <Tile value={f.goldAnswers.toLocaleString()} label={plural(f.goldAnswers, 'Gold answer')} />
        <Tile value={`${f.goldRun}`} label="longest Gold run" />
        <Tile value={`${f.streak} ${plural(f.streak, 'day')}`} label={`streak · best ${f.bestStreak}`} />
        <Tile value={duration(f.practisedMs)} label="practising" />
        {f.top && <Tile full value={`Question ${f.top.id}`} label={`most practised · ${f.top.times.toLocaleString()} ${plural(f.top.times, 'time')}`} />}
      </div>
      {f.joined && (
        <p className="mt-3.5 text-[13px] text-muted">
          Joined {new Date(f.joined).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      )}
      {me?.username && (
        <div className="mt-3 border-t border-[#ececec]">
          <Toggle
            label="Show me on the leaderboard"
            on={me.public}
            onChange={async (on) => {
              setProblem(null);
              if (on) setSheet('join');
              else setProblem(await setOnLeaderboard(false));
            }}
            last
          />
          {problem && <p role="status" className="text-[13px] text-diff-bad">{problem}</p>}
        </div>
      )}
      <UsernameSheets open={sheet} onClose={() => setSheet(null)} onJoined={onJoined} onOpenSync={onOpenSync} />
    </div>
  );
}
