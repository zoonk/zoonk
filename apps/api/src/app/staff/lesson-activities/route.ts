import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  getLessonActivitiesLaneToken,
  lessonActivitiesLaneWorkflow,
} from "@/workflows/staff/lesson-activities-lane-workflow";
import { startLessonActivitiesJob } from "@zoonk/core/staff/lesson-activities";
import { listLessonActivityLanes } from "@zoonk/core/staff/lesson-activity-runs";
import { NextResponse } from "next/server";
import { loginRefusal } from "../content-fixes/_utils/response";

const ACCEPTED = 202;

/**
 * Starts the job's lanes, or finds the ones running: a lane that stopped mid-lesson starts again
 * and picks up the lesson it held, so rerunning the command repairs a job.
 */
async function runLanes(jobId: string) {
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

export const POST = withApiErrorBoundary(async (request: Request) => {
  const result = await startLessonActivitiesJob(() => request.json());

  switch (result.status) {
    case "started":
    case "joined":
      await runLanes(result.job.id);
      return NextResponse.json({ job: result.job, status: result.status }, { status: ACCEPTED });
    case "busy":
      await runLanes(result.job.id);

      return createErrorResponse({
        code: "BUSY",
        details: { job: result.job },
        message: "Another drafting job is running. Start this one once it ends.",
        status: httpStatus.conflict,
      });
    case "limited":
      return createErrorResponse({
        code: "USAGE_LIMIT_REACHED",
        message: result.message,
        status: httpStatus.tooManyRequests,
      });
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "invalid":
      return errors.badRequest(result.message);
    case "error":
      return errors.internal();
    default:
      return result satisfies never;
  }
});
