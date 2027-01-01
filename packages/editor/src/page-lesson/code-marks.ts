import { MOST_ROWS } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type LineRange } from "@zoonk/utils/code-fence";

const toLines = (ranges: readonly LineRange[]): Set<number> =>
  new Set(
    ranges.flatMap(({ from, to }) =>
      Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index),
    ),
  );

function toRanges(lines: ReadonlySet<number>): LineRange[] {
  const sorted = [...lines].toSorted((one, other) => one - other);

  return sorted
    .filter((line) => !lines.has(line - 1))
    .map((from) => ({
      from,
      to: sorted.find((line) => line >= from && !lines.has(line + 1)) ?? from,
    }))
    .slice(0, MOST_ROWS);
}

/** Marks a line or takes its mark off. With `since`, every line from there does what it does. */
export function markLine(
  marked: readonly LineRange[],
  { line, since }: { line: number; since: number | null },
): LineRange[] {
  const lines = toLines(marked);
  const adds = !lines.has(line);
  const start = since ?? line;
  const range = toLines([{ from: Math.min(start, line), to: Math.max(start, line) }]);

  return toRanges(adds ? lines.union(range) : lines.difference(range));
}

/** Each mark stays on its line as lines are added or taken out over it. */
export function moveMarks(
  marked: readonly LineRange[],
  { after, before }: { after: string; before: string },
): LineRange[] {
  if (marked.length === 0) {
    return [];
  }

  const [now, was] = [after.split("\n"), before.split("\n")];
  const shortest = Math.min(now.length, was.length);
  const differs = now.findIndex((line, index) => line !== was[index]);
  const start = differs === -1 ? shortest : Math.min(differs, shortest);
  const longestEnd = shortest - start;

  const sameEnd = Array.from({ length: longestEnd }).findIndex(
    (_, index) => now.at(-1 - index) !== was.at(-1 - index),
  );

  const end = sameEnd === -1 ? longestEnd : sameEnd;
  const by = now.length - was.length;

  const lines = [...toLines(marked)].flatMap((line) => {
    if (line <= start || line <= Math.min(was.length - end, now.length - end)) {
      return [line];
    }

    return line > was.length - end ? [line + by] : [];
  });

  return toRanges(new Set(lines.filter((line) => line <= now.length)));
}
