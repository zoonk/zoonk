import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { type TaughtParts } from "@zoonk/core/library/lessons/taught-parts";
import { judgeLessonPartsStep } from "./steps/taught-parts-steps";

type Proven<Words> = { verdicts?: TaughtParts["verdicts"]; words: Words };

/**
 * A class counts on its lesson for what the curriculum asks, so somebody who didn't write it says which
 * parts it teaches. What's missing goes back to its writer once, and the better of the two is kept, with
 * what was said of it: a part it doesn't teach is left to the class, and never shown as taught.
 */
export async function proveTaught<Words extends { lesson: unknown }>({
  program,
  repair,
  run,
  words,
}: {
  /** The drawing's, when it's taught on one. */
  program?: string;
  repair: (missing: string[]) => Promise<Words>;
  run: LessonRun;
  words: Words;
}): Promise<Proven<Words>> {
  const first = await judgeLessonPartsStep({ lesson: words.lesson, program, run });

  if (!first || first.untaught.length === 0) {
    return { verdicts: first?.verdicts, words };
  }

  const repaired = await repair(first.untaught);
  const second = await judgeLessonPartsStep({ lesson: repaired.lesson, program, run });

  return second && second.untaught.length < first.untaught.length
    ? { verdicts: second.verdicts, words: repaired }
    : { verdicts: first.verdicts, words };
}
