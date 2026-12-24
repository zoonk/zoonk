import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { waitForRun } from "../_shared/run-token";
import { settleEach } from "../_shared/workflow-report";
import { startAnswer } from "../brands/problems/start-answer";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { askAboutPoints, placeCoursePoints, readCoursePoints } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { holdNamedLessonsStep } from "./steps/writing-steps";
import { writeLessons } from "./write-lessons";

/** A company raises its limit, or a new month opens a bill with room. */
const ROOM_WAIT = "6h";
const MAX_ROOM_WAITS = 140;

type CourseJob = Extract<TeamsJob, { job: "writeCourse" }>;

/** Its lessons, each once there's room for it on whoever's bill it's on. */
async function writeNamedLessons({ courseId, payer, requestId }: CourseJob): Promise<void> {
  await repeatUntil({
    done: (waiting: readonly string[]) => waiting.length === 0,
    run: async () => {
      const { held, waiting } = await holdNamedLessonsStep({ courseId, payer, requestId });
      await writeLessons(held);
      return waiting;
    },
    times: MAX_ROOM_WAITS,
    wait: () => sleep(ROOM_WAIT),
  });
}

/**
 * Its documents are read into rules first, so its lessons are named from every one of them, and the finished course
 * is read against the same rules. What it asks somebody never makes the lessons wait.
 */
export async function writeCourse(job: CourseJob): Promise<void> {
  const { courseId, holdId } = job;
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

    if (!isNamed) {
      return;
    }

    await writeNamedLessons(job);
    await placeCoursePoints({ analytics, course });
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}
