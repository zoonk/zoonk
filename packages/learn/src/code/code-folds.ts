import { type LineRange } from "@zoonk/utils/code-fence";

/** What a screen shows of a file without anyone scrolling it. */
const MOST_OPEN = 18;
/** Lines around a part, to know where it goes. */
const AROUND = 3;
/** Under this, a fold saves less than it takes. */
const LEAST_FOLDED = 4;

/** The lines of a long file that a screen isn't about, when it says which ones it is. */
export function listFolds({
  count,
  marked,
}: {
  count: number;
  marked: readonly LineRange[];
}): LineRange[] {
  if (count <= MOST_OPEN || marked.length === 0) {
    return [];
  }

  const starts = [0, ...marked.map(({ to }) => to + AROUND)];
  const ends = [...marked.map(({ from }) => from - AROUND), count + 1];

  return starts
    .map((start, index) => ({ from: start + 1, to: (ends[index] ?? count + 1) - 1 }))
    .filter(({ from, to }) => to - from + 1 >= LEAST_FOLDED);
}
