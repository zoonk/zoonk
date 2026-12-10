import { withApiErrorBoundary } from "@/lib/api-handler";
import { readLessonActivitiesProposal } from "@zoonk/core/staff/lesson-activity-proposals";
import { staffResponse } from "../../../../_utils/response";

export const GET = withApiErrorBoundary(
  "/staff/lesson-activity-jobs/[jobId]/proposals/[page]",
  async (
    _request: Request,
    context: RouteContext<"/staff/lesson-activity-jobs/[jobId]/proposals/[page]">,
  ) =>
    staffResponse(
      await readLessonActivitiesProposal(async () => {
        const { jobId, page } = await context.params;
        return { jobId, page: Number(page) };
      }),
    ),
);
