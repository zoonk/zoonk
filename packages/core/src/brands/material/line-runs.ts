import { type LineRange } from "@zoonk/utils/code-fence";

/**
 * Lines of a file in the order it has them, without any past its end. `4-6,7` is one run, so nothing
 * says that lines were left out between them.
 */
export function toLineRuns(
  ranges: readonly LineRange[],
  lineCount: number = Number.POSITIVE_INFINITY,
): LineRange[] {
  return ranges
    .map(({ from, to }) => ({ from: Math.max(1, from), to: Math.min(lineCount, to) }))
    .filter(({ from, to }) => from <= to)
    .toSorted((one, other) => one.from - other.from)
    .reduce<LineRange[]>((runs, range) => {
      const last = runs.at(-1);

      if (last && range.from <= last.to + 1) {
        last.to = Math.max(last.to, range.to);
      } else {
        runs.push(range);
      }

      return runs;
    }, []);
}
