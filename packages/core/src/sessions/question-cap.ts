export const QUESTION_CAP = 10;

/**
 * A group is asked whole or not at all: one that doesn't fit the room left is passed over, and a
 * later one that fits takes its place.
 */
export function takeWholeGroups<T>({
  cap = QUESTION_CAP,
  groups,
}: {
  cap?: number;
  groups: readonly (readonly T[])[];
}): T[][] {
  return groups.reduce<T[][]>((taken, group) => {
    if (taken.flat().length + group.length <= cap) {
      taken.push([...group]);
    }

    return taken;
  }, []);
}
