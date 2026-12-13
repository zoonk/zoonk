/** Even after discounting the last pair by elimination, three pairs must stand on their own. */
const MIN_PAIRS_FOR_CORRECTION = 5;

export function matchCredit({
  complete,
  mistakes,
  total,
}: {
  complete: boolean;
  mistakes: number;
  total: number;
}) {
  if (!complete || total < MIN_PAIRS_FOR_CORRECTION || mistakes !== 1) {
    return null;
  }

  return { score: (total - 1) / total };
}
