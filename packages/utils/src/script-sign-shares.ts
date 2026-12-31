const MAX_SIGNS = 10;
/** What a word that needs many signs still leaves for each lesson to come. */
const MIN_SIGNS = 3;
/** Where lessons go on past the basic set, each teaches a middling number. */
export const OPEN_ENDED_SIGNS = 8;

export const KATAKANA = /[\p{Script=Katakana}ー]/u;

/** Katakana starts in a lesson of its own, however few signs are left for the one before. */
export function countUntilKatakana(signs: readonly string[]): number {
  return signs.filter((sign) => !KATAKANA.test(sign)).length;
}

/** Where a script with no end goes on from once `lessons` more have taught what they can. */
function skipLessons({ left, lessons }: { left: readonly string[]; lessons: number }): number {
  const before = countUntilKatakana(left);
  const later = lessons - Math.ceil(before / OPEN_ENDED_SIGNS);

  return Math.min(
    left.length,
    later < 0 ? lessons * OPEN_ENDED_SIGNS : before + later * OPEN_ENDED_SIGNS,
  );
}

/**
 * A lesson's share of the signs no other lesson teaches: how many, how far a word may take it past
 * them, and where in the script's order it starts, past what the unwritten ones before it teach.
 */
export function getSignShare({
  left,
  lesson,
  lessons,
  others,
}: {
  left: readonly string[];
  lesson: number;
  lessons: number;
  others: readonly number[];
}): { limit: number; size: number; start: number } {
  const unwrittenBefore = lesson - 1 - others.filter((other) => other < lesson).length;

  if (!Number.isFinite(lessons)) {
    return {
      limit: MAX_SIGNS,
      size: OPEN_ENDED_SIGNS,
      start: skipLessons({ left, lessons: unwrittenBefore }),
    };
  }

  const lessonsLeft = Math.max(1, lessons - others.length);
  const size = Math.ceil(left.length / lessonsLeft);

  return {
    limit: Math.max(size, Math.min(MAX_SIGNS, left.length - (lessonsLeft - 1) * MIN_SIGNS)),
    size,
    start: Math.floor((unwrittenBefore * left.length) / lessonsLeft),
  };
}
