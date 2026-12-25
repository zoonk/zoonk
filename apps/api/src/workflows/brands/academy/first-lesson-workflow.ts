import { findFirstLesson, findLeadCourse } from "@zoonk/core/brands/academy/first-lesson";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { getLessonContentHookToken } from "../../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../../lessons/lesson-content-workflow";
import { startAnswer } from "../problems/start-answer";

async function findLeadCourseStep(organizationId: string) {
  "use step";
  return findLeadCourse(organizationId);
}

async function findFirstLessonStep(courseId: string) {
  "use step";
  return findFirstLesson(courseId);
}

/**
 * Whoever looks their new academy over presses its first course, and finds its first lesson written or
 * nearly. Pressing it meanwhile follows the same runs, so nothing is written twice.
 */
export async function firstLessonWorkflow(organizationId: string): Promise<void> {
  "use workflow";

  const courseId = await findLeadCourseStep(organizationId);

  if (!courseId) {
    return;
  }

  const naming = await startAnswer({ target: { id: courseId, kind: "academy" } });
  const lessonId = (await waitForRun(naming)) ? await findFirstLessonStep(courseId) : null;

  if (lessonId) {
    await startOnce(lessonContentWorkflow, [{ lessonId }], getLessonContentHookToken(lessonId));
  }
}
