import { chunk } from "@zoonk/utils/chunk";

/** How many official items are written together: about two weeks of classes. */
export const UNIT_ITEMS = 5;

export type FoundUnit = {
  /** How many of the class's times come before the first one that needs it. */
  classesBefore: number;
  itemIds: string[];
};

/**
 * What a class needs written: the unit it's in and the one after, or only the first while it hasn't started.
 * Units are the curriculum's own order, so every school that follows it asks for the same ones.
 */
export function findUnits({
  isOnlyFirst,
  itemIds,
  startedIds,
}: {
  /** A trial gets no unit ahead. */
  isOnlyFirst: boolean;
  /** The curriculum's, in order. */
  itemIds: readonly string[];
  /** What the class planned, was taught or got a lesson of. */
  startedIds: ReadonlySet<string>;
}): FoundUnit[] {
  const units = chunk(itemIds, UNIT_ITEMS);
  const reached = units.findLastIndex((unit) => unit.some((id) => startedIds.has(id)));

  if (reached === -1 || isOnlyFirst) {
    return units.slice(0, 1).map((unit) => ({ classesBefore: 0, itemIds: unit }));
  }

  const left = (units[reached] ?? []).filter((id) => !startedIds.has(id)).length;

  return units
    .slice(reached, reached + 2)
    .map((unit, index) => ({ classesBefore: index === 0 ? 0 : left, itemIds: unit }));
}
