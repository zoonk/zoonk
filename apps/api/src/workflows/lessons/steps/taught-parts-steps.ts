import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { type TaughtParts, judgeLessonParts } from "@zoonk/core/library/lessons/taught-parts";

/** Null for a lesson that owes a curriculum nothing. */
export async function judgeLessonPartsStep(input: {
  lesson: unknown;
  /** The drawing's program, when it's taught on one. */
  program?: string;
  run: LessonRun;
}): Promise<TaughtParts | null> {
  "use step";
  return judgeLessonParts(input);
}
