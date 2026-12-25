/** The most items one activity answer may list; the answer schema enforces it on what clients send. */
export const MAX_ANSWER_ITEMS = 200;

export const MAX_ANSWER_TEXT = 2000;

export const MAX_PRACTICE_BYTES = 49_152;

/** What a learner did in one practice, kept whole with their attempt, so it can't be any size. */
export function fitsPractice(work: unknown): boolean {
  return new TextEncoder().encode(JSON.stringify(work)).length <= MAX_PRACTICE_BYTES;
}
