import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settleEach } from "../_shared/workflow-report";
import { startAnswer, waitForAnswer } from "../brands/problems/start-answer";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { writeCourseCovers } from "../lessons/lesson-covers-workflow";
import { lookWithHold } from "./check-course";
import { askAboutPoints, readCoursePoints } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { closeWorkStep } from "./steps/writing-steps";
import { writeNamedLessons } from "./write-named-lessons";

type CourseJob = Extract<TeamsJob, { job: "writeCourse" }>;

/** Beside the writing, which can wait weeks for room, so a draft has its pictures while its lessons come. */
async function coverCourse({
  analytics,
  courseId,
  holdId,
}: Pick<CourseJob, "courseId" | "holdId"> & { analytics?: ContentAnalytics }): Promise<void> {
  await writeCourseCovers({ analytics, courseId });

  if (holdId) {
    await settleHoldStep(holdId, { isMade: true });
  }
}

/**
 * Its documents are read into rules first, so its lessons are named from every one of them, and the finished course
 * is read against the same rules. What it asks somebody never makes the lessons wait. Its plan is there once they're
 * named, whatever becomes of each: they can wait weeks for room, and each has a hold of its own.
 */
export async function writeCourse(job: CourseJob): Promise<void> {
  const { courseId, holdId, requestId } = job;
  const analytics: ContentAnalytics | undefined = holdId ? { holdId } : undefined;
  const course = await findPointCourseStep(courseId);

  if (!course) {
    return;
  }

  try {
    await readCoursePoints({ analytics, course });

    const { nameCourse: isNamed } = await settleEach({
      askAboutCourse: askAboutPoints({ analytics, course }),
      nameCourse: startAnswer({ analytics, target: { id: courseId, kind: "team" } }).then((runId) =>
        waitForAnswer(runId),
      ),
    });

    if (isNamed) {
      const covered = coverCourse({ analytics, courseId, holdId });

      try {
        await writeNamedLessons(job);
      } finally {
        await covered;
      }

      await lookWithHold({ course, isPaid: holdId !== null, requestId });
    }
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }

    await closeWorkStep({ ...course, by: requestId });
  }
}
