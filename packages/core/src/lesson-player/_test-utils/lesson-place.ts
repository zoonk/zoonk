import { type LessonPlace } from "../lesson-place-contract";

export function lessonPlace(stepId: string): LessonPlace {
  return { atMap: false, cases: [], examples: [], guesses: [], missing: [], samples: [], stepId };
}
