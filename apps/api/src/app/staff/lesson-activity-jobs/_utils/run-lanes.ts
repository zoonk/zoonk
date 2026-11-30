import { startOnce } from "@/workflows/_shared/run-token";
import {
  getLessonActivitiesLaneToken,
  lessonActivitiesLaneWorkflow,
} from "@/workflows/staff/lesson-activities-lane-workflow";
import { listLessonActivityLanes } from "@zoonk/core/staff/lesson-activity-runs";

/**
 * Starts the job's lanes, or finds the ones running: a lane that stopped mid-lesson starts again
 * and picks up the lesson it held, so starting or resuming the job repairs it.
 */
export async function runLanes(jobId: string) {
  const lanes = await listLessonActivityLanes(jobId);

  await Promise.all(
    lanes.map((lane) =>
      startOnce(
        lessonActivitiesLaneWorkflow,
        [{ jobId, lane }],
        getLessonActivitiesLaneToken({ jobId, lane }),
      ),
    ),
  );
}
