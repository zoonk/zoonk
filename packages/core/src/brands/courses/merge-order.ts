function isSameOrder(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

/** Puts each of `others` after the one before it that's in the list too, or first. */
function putIn({
  into,
  others,
  from,
}: {
  from: readonly string[];
  into: readonly string[];
  others: ReadonlySet<string>;
}): string[] {
  return from.reduce<string[]>(
    (list, id, index) => {
      if (!others.has(id) || list.includes(id)) {
        return list;
      }

      const before = from.slice(0, index).findLast((earlier) => list.includes(earlier));
      return list.toSpliced(before === undefined ? 0 : list.indexOf(before) + 1, 0, id);
    },
    [...into],
  );
}

/**
 * The order of a list two people changed from `base`: what either added, without what either took
 * out. Whoever moved something decides the order of the rest; once both did, `keeps` says whose stays.
 */
export function mergeOrder({
  base,
  keeps,
  mine,
  theirs,
}: Record<"base" | "mine" | "theirs", readonly string[]> & { keeps: "mine" | "theirs" }): {
  /** Both moved the same things, each another way. */
  isConflict: boolean;
  order: string[];
} {
  const [inBase, inMine, inTheirs] = [new Set(base), new Set(mine), new Set(theirs)];
  const isShared = (id: string) => inBase.has(id) && inMine.has(id) && inTheirs.has(id);
  const [was, is, now] = [base, mine, theirs].map((list) => list.filter((id) => isShared(id)));
  const iMoved = !isSameOrder(is ?? [], was ?? []);

  const isConflict =
    iMoved && !isSameOrder(now ?? [], was ?? []) && !isSameOrder(is ?? [], now ?? []);

  const isAdded = (id: string) => !inBase.has(id);

  const order =
    iMoved && (!isConflict || keeps === "mine")
      ? putIn({
          from: theirs,
          into: mine.filter((id) => isAdded(id) || inTheirs.has(id)),
          others: new Set(theirs.filter((id) => isAdded(id))),
        })
      : putIn({
          from: mine,
          into: theirs.filter((id) => isAdded(id) || inMine.has(id)),
          others: new Set(mine.filter((id) => isAdded(id))),
        });

  return { isConflict, order };
}
