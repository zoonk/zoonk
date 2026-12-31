export type ListRun = { kind: "added" | "kept" | "removed"; values: string[] };

type Lists = { after: readonly string[]; before: readonly string[] };
type IsSame = (left: string, right: string) => boolean;

/** How many entries, in order, the first ones of both lists share: a row per `before`, a column per `after`. */
function countShared({ after, before }: Lists, isSame: IsSame): number[][] {
  const rows = [[0, ...after.map(() => 0)]];

  for (const entry of before) {
    const above = rows.at(-1) ?? [];
    const row = [0];

    for (const [index, other] of after.entries()) {
      row.push(
        isSame(entry, other)
          ? (above[index] ?? 0) + 1
          : Math.max(above[index + 1] ?? 0, row[index] ?? 0),
      );
    }

    rows.push(row);
  }

  return rows;
}

function toRuns(steps: readonly { kind: ListRun["kind"]; value: string }[]): ListRun[] {
  const runs: ListRun[] = [];

  for (const { kind, value } of steps) {
    const last = runs.at(-1);

    if (last?.kind === kind) {
      last.values.push(value);
    } else {
      runs.push({ kind, values: [value] });
    }
  }

  return runs;
}

/**
 * Both lists as one, in runs. What stays is the longest order they share, as `after` writes it, and
 * what leaves comes before what takes its place. The `diff` package does this too, but it reads the
 * clock on every call, and Next.js can't ready a page before its press once the clock is read.
 */
export function compareLists({
  isSame = (left, right) => left === right,
  ...lists
}: Lists & { isSame?: IsSame }): ListRun[] {
  const { after, before } = lists;
  const shared = countShared(lists, isSame);
  const steps: { kind: ListRun["kind"]; value: string }[] = [];
  const left = { after: after.length, before: before.length };

  while (left.after > 0 || left.before > 0) {
    const count = shared[left.before]?.[left.after];

    if (left.after > 0 && shared[left.before]?.[left.after - 1] === count) {
      left.after -= 1;
      steps.push({ kind: "added", value: after[left.after] ?? "" });
    } else if (left.before > 0 && shared[left.before - 1]?.[left.after] === count) {
      left.before -= 1;
      steps.push({ kind: "removed", value: before[left.before] ?? "" });
    } else {
      left.after -= 1;
      left.before -= 1;
      steps.push({ kind: "kept", value: after[left.after] ?? "" });
    }
  }

  return toRuns(steps.toReversed());
}
