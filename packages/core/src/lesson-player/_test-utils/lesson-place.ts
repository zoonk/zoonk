import { type LessonPlace } from "../lesson-place-contract";

export function lessonPlace(stepId: string): LessonPlace {
  return {
    atMap: false,
    challenges: [],
    examples: [],
    guesses: [],
    missing: [],
    samples: [],
    stepId,
  };
}
