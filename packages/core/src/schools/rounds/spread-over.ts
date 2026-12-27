/**
 * Up to so many from groups that come in the year's own order. With more groups than room, those picked are spread
 * from the first to the last, so a test isn't all about what comes first. With fewer, each gets another in turn. What
 * comes out keeps the groups' order.
 */
export function spreadOver({
  groups,
  most,
}: {
  groups: readonly (readonly string[])[];
  most: number;
}): string[] {
  const full = groups.filter((group) => group.length > 0);

  const picked =
    full.length > most
      ? Array.from({ length: most }, (_, index) => full[Math.floor((index * full.length) / most)])
      : full;

  // One question can answer to two groups, and is asked once.
  const taken = new Map<string, number>();
  const longest = Math.max(0, ...picked.map((group) => group?.length ?? 0));

  for (let turn = 0; turn < longest; turn += 1) {
    for (const [index, group] of picked.entries()) {
      const next = group?.find((id) => !taken.has(id));

      if (next && taken.size < most) {
        taken.set(next, index);
      }
    }
  }

  return [...taken].toSorted(([, a], [, b]) => a - b).map(([id]) => id);
}
