/** The items from another place each time, so the wrong options of one screen after another differ. */
export function startAt<TItem>(items: readonly TItem[], index: number): TItem[] {
  const start = items.length > 0 ? index % items.length : 0;
  return [...items.slice(start), ...items.slice(0, start)];
}
