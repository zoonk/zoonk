/** Misses on the first answer, a self-correction and the end-of-lesson retry; a right answer after them still counts. */
export const MAX_MISSES_PER_SCREEN = 3;

/** The saved answer after which a screen records no more. Pass the newest first, and leave out `isCorrect` before grading. */
export function pickClosingAnswer({
  answers,
  isCorrect,
}: {
  answers: readonly { id: string; isCorrect: boolean }[];
  isCorrect?: boolean;
}): string | null {
  const right = answers.find((answer) => answer.isCorrect);

  if (right) {
    return right.id;
  }

  const missedEnough = isCorrect === false && answers.length >= MAX_MISSES_PER_SCREEN;
  return missedEnough ? (answers[0]?.id ?? null) : null;
}
