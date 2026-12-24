import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { waitForRun } from "../_shared/run-token";
import { settleEach } from "../_shared/workflow-report";
import { startAnswer } from "../brands/problems/start-answer";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { askAboutPoints, lookAtCourse, readCoursePoints } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { closeWorkStep } from "./steps/writing-steps";
import { writeNamedLessons } from "./write-named-lessons";

type CourseJob = Extract<TeamsJob, { job: "writeCourse" }>;

/**
 * Its documents are read into rules first, so its lessons are named from every one of them, and the finished course
 * is read against the same rules. What it asks somebody never makes the lessons wait.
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
        waitForRun(runId),
      ),
    });

    if (isNamed) {
      await writeNamedLessons(job);
      await lookAtCourse({ analytics, by: requestId, course });
    }
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }

    await closeWorkStep({ ...course, by: requestId });
  }
}
