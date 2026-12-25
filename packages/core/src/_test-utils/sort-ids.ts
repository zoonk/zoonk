/** Ids in one order, for sets a query returns in any. */
export function sortIds<Id extends string | undefined>(ids: readonly Id[]) {
  return ids.toSorted((a, b) => String(a).localeCompare(String(b)));
}
