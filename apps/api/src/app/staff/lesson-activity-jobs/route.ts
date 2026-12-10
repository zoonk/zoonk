import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startLessonActivitiesJob } from "@zoonk/core/staff/lesson-activities";
import { NextResponse } from "next/server";
import { loginRefusal } from "../content-fixes/_utils/response";
import { runLanes } from "./_utils/run-lanes";

export const POST = withApiErrorBoundary(
  "/staff/lesson-activity-jobs",
  async (request: Request) => {
    const result = await startLessonActivitiesJob(() => request.json());

    switch (result.status) {
      case "started":
      case "joined":
        await runLanes(result.job.id);

        return NextResponse.json(
          { job: result.job, status: result.status },
          { status: httpStatus.accepted },
        );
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
  },
);
