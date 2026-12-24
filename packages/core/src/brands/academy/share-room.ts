/**
 * How much of `total` each gets: an equal share, and what the small ones leave goes to the rest.
 */
export function shareRoom({ sizes, total }: { sizes: readonly number[]; total: number }): number[] {
  const smallestFirst = sizes
    .map((size, index) => ({ index, size }))
    .toSorted((one, other) => one.size - other.size);

  const given = smallestFirst.reduce(
    ({ left, shares }, { index, size }, place) => {
      const share = Math.min(size, Math.floor(left / (sizes.length - place)));
      return { left: left - share, shares: new Map([...shares, [index, share]]) };
    },
    { left: total, shares: new Map<number, number>() },
  );

  return sizes.map((_, index) => given.shares.get(index) ?? 0);
}
