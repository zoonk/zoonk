import { repeatUntil } from "../_shared/repeat-until";
import { saveTranslationStep, translateLessonStep } from "./steps/translate-lesson-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

/** What a ruler found goes back this many times. A word or two that's tight still reads. */
const MAX_TRIES = 3;

type Translated = NonNullable<Awaited<ReturnType<typeof translateLessonStep>>>;

function pickBetter(before: Translated | undefined, after: Translated): Translated {
  if (!before) {
    return after;
  }

  if (Boolean(before.lesson) !== Boolean(after.lesson)) {
    return after.lesson ? after : before;
  }

  return after.problems.length < before.problems.length ? after : before;
}

/**
 * A company's lesson in another language keeps the first one's drawing, and only its words are said again.
 */
export async function translateTwin(input: WriteInput): Promise<LessonWriteOutcome> {
  const { analytics, lessonId, wait, workflowRunId } = input;

  const translated = await repeatUntil<Translated | undefined>({
    done: (words) => words !== undefined && words.lesson !== null && words.problems.length === 0,
    run: async (before) => {
      const after = await translateLessonStep({ analytics, before, lessonId, wait, workflowRunId });
      return after ? pickBetter(before, after) : before;
    },
    times: MAX_TRIES,
  });

  if (!translated?.lesson) {
    throw new Error(
      `A lesson couldn't be said in its language on its drawing: ${translated?.problems.join("; ") ?? "nothing came back"}`,
    );
  }

  return saveTranslationStep({ input, translated });
}
