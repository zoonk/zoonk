/** A time a class meets, in the order it comes. */
export type OpenTime = { day: string; slot: number };

/** What a class has on a day, planned or already over. */
export type PlannedTime = OpenTime & {
  itemIds: readonly string[];
  state: "planned" | "skipped" | "taught";
};

function toKey({ day, slot }: OpenTime): string {
  return `${day}:${slot}`;
}

const isLive = ({ itemIds, state }: PlannedTime) => itemIds.length > 0 && state !== "skipped";

/** What a class has left of its curriculum, in its order: neither taught nor planned. */
export function listLeft({
  itemIds,
  planned,
  taughtItemIds,
}: {
  itemIds: readonly string[];
  planned: readonly PlannedTime[];
  taughtItemIds: readonly string[];
}): string[] {
  const settled = new Set([
    ...taughtItemIds,
    ...planned.filter((one) => isLive(one)).flatMap((one) => one.itemIds),
  ]);

  return itemIds.filter((id) => !settled.has(id));
}

/**
 * The next items of the curriculum for the times nobody planned, in its order. What was taught or is
 * planned isn't suggested again. A class that didn't happen gives its item back, so it comes next, and a
 * holiday has no time to fill.
 */
export function suggestPlans({
  itemIds,
  planned,
  taughtItemIds,
  times,
}: {
  /** The curriculum's, in order. */
  itemIds: readonly string[];
  planned: readonly PlannedTime[];
  taughtItemIds: readonly string[];
  /** From now on. */
  times: readonly OpenTime[];
}): (OpenTime & { itemId: string })[] {
  // A skipped class is over: its time isn't free, and neither is one with a plan.
  const full = new Set(
    planned
      .filter(({ itemIds: own, state }) => own.length > 0 || state !== "planned")
      .map((time) => toKey(time)),
  );

  const next = listLeft({ itemIds, planned, taughtItemIds });

  return times
    .filter((time) => !full.has(toKey(time)))
    .flatMap(({ day, slot }, index) => {
      const itemId = next[index];
      return itemId ? [{ day, itemId, slot }] : [];
    });
}
