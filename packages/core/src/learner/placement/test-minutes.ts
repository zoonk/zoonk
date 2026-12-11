import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";

/** What one question takes in every knowledge test: the course, language level and focus tests. */
const SECONDS_PER_QUESTION = 32;

export function getTestMinutes(questions: number): number {
  return questions === 0
    ? 0
    : Math.max(1, Math.round((questions * SECONDS_PER_QUESTION * MS_PER_SECOND) / MS_PER_MINUTE));
}
