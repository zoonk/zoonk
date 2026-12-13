/** Exam-format reading and working takes longer than quick reviews. */
export const PRACTICE_MINUTES_PER_QUESTION = 1.5;

export const WRITTEN_OR_SPOKEN_MINUTES = 2;

export function toMinutes(value: number): number {
  return Math.max(1, Math.round(value));
}
