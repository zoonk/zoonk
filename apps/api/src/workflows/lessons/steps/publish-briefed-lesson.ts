import { createStepStream } from "@/workflows/_shared/stream-status";
import { type LessonToSave } from "@zoonk/core/library/drawings/save-lesson-screens";
import { isLessonSavedByRun } from "@zoonk/core/library/generation/lesson-generation-state";
import { type LessonCheckPlan } from "@zoonk/core/library/lessons/write-lesson-content";
import { type LessonStreamStep } from "./lesson-progress-step";
import { type LessonWriteOutcome, type WriteInput } from "./write-lesson-content-step";

type Published = Extract<LessonWriteOutcome, { status: "published" }>;

/** Its pictures are settled, or it has none, and its words are being written. */
export async function reportWriting(entityId: string): Promise<void> {
  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId, status: "completed", step: "drawPictures" });
  await stream.status({ entityId, status: "started", step: "writeLesson" });
}

/** Saves a lesson made from its brief, once for its run. */
export async function publishBriefedLesson({
  input: { analytics, lessonId, planGoalId, workflowRunId },
  published,
  save,
  verdicts,
}: {
  input: WriteInput;
  published: Pick<Published, "imageScope" | "isMarked">;
  save: (lesson: LessonToSave) => Promise<LessonCheckPlan | null>;
  verdicts?: LessonToSave["verdicts"];
}): Promise<LessonWriteOutcome> {
  const outcome = { ...published, isLanguage: false, status: "published" } as const;

  // The runtime runs a step's body again when its result was lost after the body ended.
  if (await isLessonSavedByRun({ lessonId, workflowRunId })) {
    return { ...outcome, check: null };
  }

  const check = await save({
    directGoalId: analytics?.goalId,
    lessonId,
    planGoalId,
    verdicts,
    workflowRunId,
  });

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: lessonId, status: "completed", step: "writeLesson" });

  return check ? { ...outcome, check } : { status: "notWritten" };
}
