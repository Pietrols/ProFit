// Session progress as someone would say it mid-workout. Skipped and extra sets are only mentioned
// when there are some, so a workout that follows the plan reads as one short line.

export type ProgressCounts = {
  completed: number;
  total: number;
  originalCompleted: number;
  originalTotal: number;
  originalOmitted: number;
  addedCompleted: number;
};

export function progressLine({
  completed,
  total,
}: Pick<ProgressCounts, 'completed' | 'total'>): string {
  return `${completed} of ${total} ${total === 1 ? 'set' : 'sets'} done`;
}

// What happened to the routine as it was planned, or null when nothing about it changed.
export function routineLine(counts: ProgressCounts): string | null {
  const { originalCompleted, originalTotal, originalOmitted, addedCompleted } = counts;
  if (!originalOmitted && !addedCompleted && originalTotal === counts.total) return null;
  return [
    `Your routine: ${progressLine({ completed: originalCompleted, total: originalTotal })}`,
    originalOmitted ? `${originalOmitted} skipped` : null,
    addedCompleted ? `${addedCompleted} extra` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export function finishQuestion(counts: ProgressCounts): string {
  const left = counts.total - counts.completed;
  if (left <= 0) return `Finish? ${progressLine(counts)}.`;
  return `Finish now? ${progressLine(counts)}, ${left} left. Sets you did not log count as missed.`;
}
