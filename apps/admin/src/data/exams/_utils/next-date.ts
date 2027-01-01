/** The first of these still ahead, else the last one there was. */
export function getNextDate({
  dates,
  now,
}: {
  dates: readonly (Date | null)[];
  now: Date;
}): Date | null {
  const inOrder = dates
    .filter((date) => date !== null)
    .toSorted((first, second) => first.getTime() - second.getTime());

  return inOrder.find((date) => date.getTime() >= now.getTime()) ?? inOrder.at(-1) ?? null;
}
