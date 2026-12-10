import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import {
  readLessonActivitiesJob,
  resumeLessonActivitiesJob,
} from "@zoonk/core/staff/lesson-activities";
import { NextResponse } from "next/server";
import { staffResponse } from "../../_utils/response";
import { loginRefusal } from "../../content-fixes/_utils/response";
import { runLanes } from "../_utils/run-lanes";

type Context = RouteContext<"/staff/lesson-activity-jobs/[jobId]">;

export const GET = withApiErrorBoundary(
  "/staff/lesson-activity-jobs/[jobId]",
  async (_request: Request, context: Context) =>
    staffResponse(await readLessonActivitiesJob(() => context.params)),
);

/** Resumes a job: starts any lane that stopped, and answers with its progress. */
export const POST = withApiErrorBoundary(
  "/staff/lesson-activity-jobs/[jobId]",
  async (_request: Request, context: Context) => {
    const result = await resumeLessonActivitiesJob(() => context.params);

    switch (result.status) {
      case "resumed":
        await runLanes(result.job.id);
        return NextResponse.json({ job: result.job });
      case "unauthorized":
      case "forbidden":
      case "missingScope":
        return loginRefusal(result.status);
      case "invalid":
        return errors.badRequest(result.message);
      case "notFound":
        return errors.notFound(result.message);
      case "error":
        return errors.internal();
      default:
        return result satisfies never;
    }
  },
);
