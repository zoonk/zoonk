import { type LineRange } from "@zoonk/utils/code-fence";

/** Past this many pairs of lines, comparing two versions takes longer than anyone waits. */
const MOST_PAIRS = 4_000_000;

/** How long the longest run of lines both keep is, from each pair of lines on. */
function countKept(before: readonly string[], after: readonly string[]): Uint32Array {
  const width = after.length + 1;
  const kept = new Uint32Array((before.length + 1) * width);

  for (let old = before.length - 1; old >= 0; old -= 1) {
    for (let now = after.length - 1; now >= 0; now -= 1) {
      const at = old * width + now;

      kept[at] =
        before[old] === after[now]
          ? (kept[at + width + 1] ?? 0) + 1
          : Math.max(kept[at + width] ?? 0, kept[at + 1] ?? 0);
    }
  }

  return kept;
}

function findNewLines(before: readonly string[], after: readonly string[]): number[] {
  const width = after.length + 1;
  const kept = countKept(before, after);
  const added: number[] = [];
  let old = 0;
  let now = 0;

  while (now < after.length) {
    const at = old * width + now;

    if (old < before.length && before[old] === after[now]) {
      old += 1;
      now += 1;
    } else if (old < before.length && (kept[at + width] ?? 0) >= (kept[at + 1] ?? 0)) {
      old += 1;
    } else {
      added.push(now + 1);
      now += 1;
    }
  }

  return added;
}

export function toRanges(lines: readonly number[]): LineRange[] {
  return lines.reduce<LineRange[]>((ranges, line) => {
    const last = ranges.at(-1);

    if (last?.to === line - 1) {
      last.to = line;
    } else {
      ranges.push({ from: line, to: line });
    }

    return ranges;
  }, []);
}

const toLines = (code: string) => code.split("\n").map((line) => line.trimEnd());

/** The lines of a file that the version before it didn't have. None when all of them are new. */
export function markNewLines({ after, before }: { after: string; before: string }): LineRange[] {
  const [old, now] = [toLines(before), toLines(after)];

  if (old.length * now.length > MOST_PAIRS) {
    return [];
  }

  const added = findNewLines(old, now).filter((line) => now[line - 1] !== "");
  return added.length === now.filter((line) => line !== "").length ? [] : toRanges(added);
}
