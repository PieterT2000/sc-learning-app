import { getMarkCounts, MARK_LABELS, questionMark, type ProgressState } from '@/lib/progressStore';
import { MARK_ORDER, MARK_STYLE } from './markStyles';

/** A progress bar with one segment per question, coloured by its mark. */
export function QuestionBar({
  ids,
  progress,
  currentId,
}: {
  ids: number[];
  progress: ProgressState;
  currentId?: number;
}) {
  const counts = getMarkCounts(progress, ids);
  const summary = MARK_ORDER.map((m) => `${counts[m]} ${MARK_LABELS[m].toLowerCase()}`).join(', ');

  return (
    <div
      role="img"
      aria-label={summary}
      className={`flex h-3 items-center ${ids.length <= 40 ? 'gap-0.5' : ''}`}
    >
      {/* Number order, even when a session starts partway through the set. */}
      {[...ids].sort((a, b) => a - b).map((id) => (
        <span
          key={id}
          className={`flex-1 ${MARK_STYLE[questionMark(progress, id)].fill} ${
            id === currentId ? 'h-3 rounded-sm ring-2 ring-accent' : 'h-2'
          }`}
        />
      ))}
    </div>
  );
}
