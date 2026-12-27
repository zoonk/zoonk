import {
  canRedraftLesson,
  getLessonGenerationState,
  isLessonSavedByRun,
} from "@zoonk/core/library/generation/lesson-generation-state";
import {
  type HeardDraft,
  type HeardReading,
  draftHeardLesson,
  holdBackHeardLesson,
  judgeHeardLesson,
  saveHeardLesson,
} from "@zoonk/core/library/lessons/heard/heard-lesson";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import {
  getLessonImageScope,
  getLessonWriteTarget,
} from "@zoonk/core/library/lessons/lesson-write-target";
import { type LessonWriteOutcome } from "./write-lesson-content-step";

/** Whether it's for children who don't read yet, which has a writer and a player of its own. */
export async function isHeardLessonStep(lessonId: string): Promise<boolean> {
  "use step";

  return (await getLessonWriteTarget(lessonId))?.writer === "heard";
}

export async function draftHeardLessonStep(
  input: Parameters<typeof draftHeardLesson>[0],
): Promise<HeardDraft> {
  "use step";

  return draftHeardLesson(input);
}

export async function judgeHeardLessonStep(
  input: Parameters<typeof judgeHeardLesson>[0],
): Promise<HeardReading> {
  "use step";

  return judgeHeardLesson(input);
}

export async function saveHeardLessonStep(
  input: Parameters<typeof saveHeardLesson>[0],
): Promise<LessonWriteOutcome> {
  "use step";

  // The runtime runs a step's body again when its result was lost after the body ended.
  const isSaved = (await isLessonSavedByRun(input)) || (await saveHeardLesson(input));
  const imageScope: ImageScope = isSaved ? await getLessonImageScope(input.lessonId) : null;

  return isSaved
    ? { check: null, imageScope, isHeard: true, isLanguage: false, status: "published" }
    : { status: "notWritten" };
}

export async function holdBackHeardLessonStep(
  input: Parameters<typeof holdBackHeardLesson>[0],
): Promise<LessonWriteOutcome> {
  "use step";

  await holdBackHeardLesson(input);

  return {
    redraft: canRedraftLesson(await getLessonGenerationState(input.lessonId)),
    status: "heldBack",
  };
}
