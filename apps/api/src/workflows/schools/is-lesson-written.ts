import { start } from "workflow/api";
import { joinRun } from "../_shared/run-token";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { type LessonContentInput, lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { readLessonStatusStep } from "../lessons/steps/read-lesson-status-step";
import { hasUnpicturedQuestionStep, reopenLessonPicturesStep } from "./steps/school-unit-steps";

/** The lesson draws its pictures on its own, so this waits for them, and tries once more for a lost one. */
async function hasItsPictures({
  analytics,
  lessonId,
}: {
  analytics: LessonContentInput["analytics"];
  lessonId: string;
}): Promise<boolean> {
  const draw = async () => joinRun(await start(lessonImagesWorkflow, [{ analytics, lessonId }]));
  await draw();

  if ((await reopenLessonPicturesStep(lessonId)) > 0) {
    await draw();
  }

  return !(await hasUnpicturedQuestionStep(lessonId));
}

/** Whether it can be opened, with its pictures. */
export async function isLessonWritten(input: LessonContentInput): Promise<boolean> {
  const { analytics, lessonId } = input;

  if ((await readLessonStatusStep(lessonId)) !== "ready") {
    await joinRun(await start(lessonContentWorkflow, [{ ...input, wait: "later" }]));
  }

  return (
    (await readLessonStatusStep(lessonId)) === "ready" && hasItsPictures({ analytics, lessonId })
  );
}
