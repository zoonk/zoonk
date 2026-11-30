import { withApiErrorBoundary } from "@/lib/api-handler";
import { readLessonActivitiesJob } from "@zoonk/core/staff/lesson-activities";
import { staffResponse } from "../../_utils/response";

export const GET = withApiErrorBoundary(
  async (_request: Request, context: RouteContext<"/staff/lesson-activities/[jobId]">) =>
    staffResponse(await readLessonActivitiesJob(() => context.params)),
);
