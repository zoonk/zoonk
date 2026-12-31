import { repeatUntil } from "../_shared/repeat-until";
import {
  isTranslationStep,
  saveTranslationStep,
  translateLessonStep,
} from "./steps/translate-lesson-steps";
import { type LessonWriteOutcome, type WriteInput } from "./steps/write-lesson-content-step";

/** What a ruler found goes back this many times. A word or two that's tight still reads. */
const MAX_TRIES = 3;

type Translated = NonNullable<Awaited<ReturnType<typeof translateLessonStep>>>;

function pickBetter(before: Translated | undefined, after: Translated): Translated {
  const isBetter =
    !before?.lesson || (after.lesson !== null && after.problems.length < before.problems.length);

  return isBetter ? after : before;
}

/**
 * A company's lesson in another language keeps the first one's drawing, and only its words are said again. Null for any
 * other lesson.
 */
export async function translateTwin(input: WriteInput): Promise<LessonWriteOutcome | null> {
  const { analytics, lessonId, wait, workflowRunId } = input;

  if (!(await isTranslationStep(lessonId))) {
    return null;
  }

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
