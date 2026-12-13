// The worktree sweep imports this file before a new worktree has dependencies, so it imports only from Node.

const SECOND_MS = 1000;
const MINUTE_S = 60;
const HOUR_S = 60 * MINUTE_S;
const DAY_S = 24 * HOUR_S;

/** Reads `ps`'s `etime` and `time` columns, `[[days-]hours:]minutes:seconds[.hundredths]`. */
export function parseElapsedMs(elapsed: string): number | undefined {
  const groups =
    /^(?:(?:(?<days>\d+)-)?(?<hours>\d+):)?(?<minutes>\d+):(?<seconds>\d+(?:\.\d+)?)$/u.exec(
      elapsed.trim(),
    )?.groups;

  if (!groups) {
    return undefined;
  }

  const { days = "0", hours = "0", minutes = "0", seconds = "0" } = groups;

  return Math.round(
    (Number(days) * DAY_S + Number(hours) * HOUR_S + Number(minutes) * MINUTE_S + Number(seconds)) *
      SECOND_MS,
  );
}
