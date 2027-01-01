import { GAP } from "../material-contract";

/** The lines someone would have to type, whatever blank ones or spaces sit around them. */
export function toCodeLines(code: string): string[] {
  return code
    .split(/\r?\n/u)
    .map((line) => line.trimEnd())
    .filter((line) => line !== "");
}

function splitAtGaps(lines: readonly string[]): string[][] {
  return lines
    .reduce<string[][]>(
      (runs, line) => {
        if (line.trim() === GAP) {
          runs.push([]);
        } else {
          runs.at(-1)?.push(line);
        }

        return runs;
      },
      [[]],
    )
    .filter((run) => run.length > 0);
}

function findRun(source: readonly string[], run: readonly string[], from: number): number {
  for (let start = from; start + run.length <= source.length; start += 1) {
    if (run.every((line, offset) => source[start + offset] === line)) {
      return start + run.length;
    }
  }

  return -1;
}

/** Whether `code` is lines of `source` in their order, with a mark wherever some were left out. */
export function isRunOf(code: string, source: string): boolean {
  const lines = toCodeLines(source);
  const runs = splitAtGaps(toCodeLines(code));

  const end = runs.reduce((from, run) => (from === -1 ? -1 : findRun(lines, run, from)), 0);

  return runs.length > 0 && end !== -1;
}

const SAYS_SOMETHING = /[\p{L}\p{N}]/u;

/** How much of `code` is in `other` too, from 0 to 1. Brackets alone say nothing. */
export function shareOf(code: string, other: string): number {
  const lines = toCodeLines(code).filter((line) => SAYS_SOMETHING.test(line));
  const known = new Set(toCodeLines(other).map((line) => line.trim()));
  const kept = lines.filter((line) => known.has(line.trim())).length;
  return lines.length === 0 ? 1 : kept / lines.length;
}
