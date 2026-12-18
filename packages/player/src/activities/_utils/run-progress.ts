export const HINT_OFFER = { runs: 2, seconds: 90 };

export type RunProgress = { error: boolean; matches: number[]; stalled: number };

export function nextProgress({
  error,
  matches,
  previous,
}: Omit<RunProgress, "stalled"> & { previous: RunProgress }) {
  const improved =
    (!error && previous.error) || matches.some((row) => !previous.matches.includes(row));

  return { error, matches, stalled: improved ? 0 : previous.stalled + 1 };
}
