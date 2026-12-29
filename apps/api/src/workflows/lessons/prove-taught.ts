import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { type TaughtParts } from "@zoonk/core/library/lessons/taught-parts";
import { judgeLessonPartsStep } from "./steps/taught-parts-steps";

type Written = { lesson: unknown; problems: { broken: string[]; weak: string[] } };

/**
 * A class counts on its lesson for what the curriculum asks, so somebody who didn't write it says
 * whether it teaches each part. What's missing goes back to its writer once, and it's read again.
 */
export async function proveTaught<Words extends Written>({
  program,
  repair,
  run,
  words,
}: {
  /** The drawing's, when it's taught on one. */
  program?: string;
  repair: (words: Words) => Promise<Words>;
  run: LessonRun;
  words: Words;
}): Promise<TaughtParts & { words: Words }> {
  const judge = async (lesson: unknown) =>
    (await judgeLessonPartsStep({ lesson, program, run })) ?? { untaught: [], verdicts: [] };

  if (!run.brief.curriculum) {
    return { untaught: [], verdicts: [], words };
  }

  const first = await judge(words.lesson);

  if (first.untaught.length === 0) {
    return { ...first, words };
  }

  const { broken, weak } = words.problems;

  const repaired = await repair({
    ...words,
    problems: { broken, weak: [...weak, ...first.untaught] },
  });

  return { ...(await judge(repaired.lesson)), words: repaired };
}
