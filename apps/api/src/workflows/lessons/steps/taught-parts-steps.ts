import { type LessonRun } from "@zoonk/core/library/drawings/lesson-run";
import { holdBackLessonDraft } from "@zoonk/core/library/generation/hold-back-lesson";
import {
  canRedraftLesson,
  getLessonGenerationState,
} from "@zoonk/core/library/generation/lesson-generation-state";
import { type TaughtParts, judgeLessonParts } from "@zoonk/core/library/lessons/taught-parts";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

export async function judgeLessonPartsStep(input: {
  lesson: unknown;
  /** The drawing's program, when it's taught on one. */
  program?: string;
  run: LessonRun;
}): Promise<TaughtParts | null> {
  "use step";
  return judgeLessonParts(input);
}

/** What it still doesn't teach, so the next draft starts over. */
export async function holdBackUntaughtStep({
  input: { lessonId, workflowRunId },
  model,
  untaught,
}: {
  input: WriteInput;
  model: string;
  untaught: string[];
}): Promise<LessonWriteOutcome> {
  "use step";

  await holdBackLessonDraft({
    lessonId,
    model,
    problems: untaught.map((problem) => ({ problem, screen: null })),
    workflowRunId,
  });

  return {
    redraft: canRedraftLesson(await getLessonGenerationState(lessonId)),
    status: "heldBack",
  };
}
