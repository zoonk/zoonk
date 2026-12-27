/** A test for many classes, from its draft to its last day. */
export function getRoundPath(roundId: string) {
  return `/results/rounds/${roundId}` as const;
}

/** What one grade is asked of it in one subject. */
export function getRoundTestPath({
  roundId,
  roundTestId,
}: {
  roundId: string;
  roundTestId: string;
}) {
  return `/results/rounds/${roundId}/${roundTestId}` as const;
}
