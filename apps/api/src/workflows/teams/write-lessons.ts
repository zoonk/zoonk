import { type HeldLesson, type TeamsJob } from "@zoonk/core/teams/jobs";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { giveBackUnusedStep } from "../brands/steps/hold-steps";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { restoreEarlierLessonStep } from "../lessons/steps/approved-rewrite-steps";
import { lookWithHold } from "./check-course";
import { findPointCourseStep } from "./steps/point-steps";
import {
  closeWorkStep,
  openDraftLessonStep,
  settleLibraryEditionsStep,
} from "./steps/writing-steps";

type Writing = { again?: string | null; analytics?: ContentAnalytics };

/**
 * The hold goes with the run, which settles it. When somebody else's run is already writing the lesson, that one pays
 * and this hold is given back whole.
 */
async function writeLesson(
  { holdId, lessonId }: HeldLesson,
  { again, analytics }: Writing,
): Promise<void> {
  try {
    const earlier = again
      ? await deliverCourseContent(openDraftLessonStep({ lessonId, run: again }))
      : null;

    if (again && !earlier) {
      return;
    }

    try {
      await waitForRun(
        await startOnce(
          lessonContentWorkflow,
          [{ analytics, lessonId, payer: { holdId }, wait: "later" }],
          getLessonContentHookToken(lessonId),
        ),
      );
    } finally {
      if (earlier) {
        await deliverCourseContent(restoreEarlierLessonStep({ earlier, lessonId }));
      }
    }
  } finally {
    if (holdId) {
      await giveBackUnusedStep(holdId);
    }
  }
}

/** All at once: whoever reads the course before saying yes waits for the last one. */
export async function writeLessons(
  lessons: readonly HeldLesson[],
  writing: Writing = {},
): Promise<void> {
  await settle(
    "teamsLessons",
    lessons.map((lesson) => writeLesson(lesson, writing)),
  );
}

/** The course is then read against its rules again. */
export async function writeAskedLessons({
  again,
  courseId,
  isTest,
  lessons,
  requestId,
}: Extract<TeamsJob, { job: "writeLessons" }>): Promise<void> {
  const course = courseId && (await findPointCourseStep(courseId));
  const isPaid = lessons.some(({ holdId }) => holdId !== null);

  try {
    await writeLessons(lessons, { again: again ? `teams:${requestId}` : null });
    await settleLibraryEditionsStep(lessons.map(({ lessonId }) => lessonId));

    if (course && !isTest) {
      await lookWithHold({ course, isPaid, requestId });
    }
  } finally {
    if (course) {
      await closeWorkStep({ ...course, by: requestId });
    }
  }
}
