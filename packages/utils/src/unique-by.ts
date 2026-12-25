/** The first item for each key, in order. */
export function uniqueBy<T>(items: readonly T[], getKey: (item: T) => unknown): T[] {
  const seen = new Set<unknown>();

  return items.filter((item) => {
    const key = getKey(item);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
}
