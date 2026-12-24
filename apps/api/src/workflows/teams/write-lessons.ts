import { type HeldLesson, type TeamsJob } from "@zoonk/core/teams/jobs";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce, waitForRun } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { restoreEarlierLessonStep } from "../lessons/steps/approved-rewrite-steps";
import { placeCoursePoints } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { openDraftLessonStep, settleLibraryEditionsStep } from "./steps/writing-steps";

/**
 * The hold goes with the run and ends with it. When somebody else's run is already writing the lesson, that one
 * pays and this hold is given back whole.
 */
async function writeLesson({ holdId, lessonId }: HeldLesson, again: string | null): Promise<void> {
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
          [{ lessonId, payer: { holdId }, wait: "soon" }],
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
      await settleHoldStep(holdId);
    }
  }
}

/** All at once: whoever reads the course before saying yes waits for the last one. */
export async function writeLessons(
  lessons: readonly HeldLesson[],
  { again = null }: { again?: string | null } = {},
): Promise<void> {
  await settle(
    "teamsLessons",
    lessons.map((lesson) => writeLesson(lesson, again)),
  );
}

/**
 * Lessons somebody asked for in a course that has others: the ones that failed, or a written one that gets a rule
 * it didn't have. The course is then read against its rules again, on the first of their holds.
 */
export async function writeAskedLessons({
  again,
  courseId,
  lessons,
  requestId,
}: Extract<TeamsJob, { job: "writeLessons" }>): Promise<void> {
  await writeLessons(lessons, { again: again ? `teams:${requestId}` : null });
  await settleLibraryEditionsStep(lessons.map(({ lessonId }) => lessonId));
  const course = courseId && (await findPointCourseStep(courseId));

  if (course) {
    const holdId = lessons.find((lesson) => lesson.holdId)?.holdId;
    await placeCoursePoints({ analytics: holdId ? { holdId } : undefined, course });
  }
}
