import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { settleEach } from "../_shared/workflow-report";
import { startWriting, waitForWriting } from "../brands/written-courses/start-writing";
import { writeCourseCovers } from "../lessons/lesson-covers-workflow";
import { lookWithHold } from "./check-course";
import { askAboutPoints, readCoursePoints } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { closeWorkStep } from "./steps/writing-steps";
import { writeNamedLessons } from "./write-named-lessons";

/**
 * Its documents are read into rules first, so its lessons are named from every one of them. All of it is on us, their
 * pictures included, and what it asks somebody never makes the names wait. A course a company pays for ends here until
 * somebody says to write it (`writeCourse`). One nobody pays for goes on by itself, its pictures beside the writing.
 */
export async function nameCourse({
  courseId,
  payer,
  requestId,
}: Extract<TeamsJob, { job: "nameCourse" }>): Promise<void> {
  const course = await findPointCourseStep(courseId);

  if (!course) {
    return;
  }

  try {
    await readCoursePoints({ course });

    const { nameCourse: isNamed } = await settleEach({
      askAboutCourse: askAboutPoints({ course }),
      nameCourse: startWriting({ target: { id: courseId, kind: "team" } }).then((runId) =>
        waitForWriting(runId),
      ),
    });

    if (isNamed) {
      await settleEach({
        coverLessons: writeCourseCovers({ courseId }),
        writeLessons:
          payer.kind === "free" ? writeNamedLessons({ courseId, payer, requestId }) : undefined,
      });

      // Its lessons can all be there by now, and whoever ends last looks for its rules in them.
      await lookWithHold({ course, isPaid: payer.kind === "company", requestId });
    }
  } finally {
    await closeWorkStep({ ...course, by: requestId });
  }
}
