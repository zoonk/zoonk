/** Exam-format reading and working takes longer than quick reviews. */
export const PRACTICE_MINUTES_PER_QUESTION = 1.5;

/** Typing or saying a whole answer takes longer than picking one. */
export const WRITTEN_OR_SPOKEN_MINUTES = 2;

/** Shorter than this, a block isn't worth a stop of its own. */
export const MIN_BLOCK_MINUTES = 3;

export function toMinutes(value: number): number {
  return Math.max(1, Math.round(value));
}

export function sumBlockMinutes(blocks: readonly { estimatedMinutes: number | null }[]): number {
  return blocks.reduce((sum, block) => sum + (block.estimatedMinutes ?? 0), 0);
}
