export type ListRun = { kind: "added" | "kept" | "removed"; values: string[] };

type Kind = ListRun["kind"];
type Run = { count: number; earlier: Run | null; kind: Kind };

/** One way through both lists: how much of `before` it has read, and the runs it took to get there. */
type Path = { last: Run | null; read: number };

function step({ last, read }: Path, kind: "added" | "removed"): Path {
  return {
    last:
      last?.kind === kind ? { ...last, count: last.count + 1 } : { count: 1, earlier: last, kind },
    read: kind === "removed" ? read + 1 : read,
  };
}

function listRuns(last: Run | null): Run[] {
  const runs: Run[] = [];

  for (let run = last; run; run = run.earlier) {
    runs.push(run);
  }

  return runs.toReversed();
}

/** Each run with its entries. What both lists keep reads as `after` writes it. */
function readRuns(last: Run | null, { after, before }: Lists): ListRun[] {
  const at = { after: 0, before: 0 };

  return listRuns(last).map(({ count, kind }) => {
    const values =
      kind === "removed"
        ? before.slice(at.before, at.before + count)
        : after.slice(at.after, at.after + count);

    at.before += kind === "added" ? 0 : count;
    at.after += kind === "removed" ? 0 : count;
    return { kind, values };
  });
}

type Lists = { after: readonly string[]; before: readonly string[] };

/**
 * Both lists as one, in runs, with as few entries added and removed as there can be: Myers' diff,
 * whose cost grows with what changed and not with how long the lists are. The `diff` package does
 * this too, but it reads the clock on every call, and Next.js can't ready a page before its press
 * once the clock is read.
 */
export function compareLists({
  isSame = (left, right) => left === right,
  ...lists
}: Lists & { isSame?: (left: string, right: string) => boolean }): ListRun[] {
  const { after, before } = lists;

  // The furthest path on each diagonal: what it read of `before`, less what it read of `after`.
  const paths: (Path | null)[] = Array.from(
    { length: before.length + after.length + 3 },
    () => null,
  );

  const placeOf = (diagonal: number) => diagonal + after.length + 1;
  // Past the end of a list, the diagonals beyond it lead nowhere.
  const open = { from: Number.NEGATIVE_INFINITY, to: Number.POSITIVE_INFINITY };

  /** The better of the two paths one edit away, where a tie removes before it adds. */
  function reach(diagonal: number): Path | null {
    const toRemove = paths[placeOf(diagonal - 1)];
    const toAdd = paths[placeOf(diagonal + 1)];
    const canRemove = toRemove && toRemove.read < before.length;
    const canAdd = toAdd && toAdd.read - diagonal <= after.length;

    if (canAdd && !(canRemove && toRemove.read >= toAdd.read)) {
      return step(toAdd, "added");
    }

    return canRemove ? step(toRemove, "removed") : null;
  }

  /** Reads on for as long as both lists say the same. */
  function keepReading({ last, read }: Path, diagonal: number): Path {
    const isKept = (index: number) => {
      const was = before[index];
      const is = after[index - diagonal];
      return was !== undefined && is !== undefined && isSame(was, is);
    };

    const next = { read };

    while (isKept(next.read)) {
      next.read += 1;
    }

    const count = next.read - read;

    return count > 0
      ? { last: { count, earlier: last, kind: "kept" }, read: next.read }
      : { last, read };
  }

  for (let edits = 0; edits <= before.length + after.length; edits += 1) {
    const from = Math.max(open.from, -edits);

    for (let diagonal = from; diagonal <= Math.min(open.to, edits); diagonal += 2) {
      const start = edits === 0 ? { last: null, read: 0 } : reach(diagonal);
      const path = start && keepReading(start, diagonal);
      const isBeforeRead = path !== null && path.read >= before.length;
      const isAfterRead = path !== null && path.read - diagonal >= after.length;

      if (isBeforeRead && isAfterRead) {
        return readRuns(path.last, lists);
      }

      paths[placeOf(diagonal)] = path;

      if (isBeforeRead) {
        open.to = Math.min(open.to, diagonal - 1);
      }

      if (isAfterRead) {
        open.from = Math.max(open.from, diagonal + 1);
      }
    }
  }

  return [];
}
