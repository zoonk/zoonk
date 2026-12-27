import { withApiErrorBoundary } from "@/lib/api-handler";
import { getStaffDrawnLesson } from "@zoonk/core/staff/drawn-lesson";
import { staffResponse } from "../../_utils/response";

export const GET = withApiErrorBoundary(
  "/staff/drawn-lessons/[lessonId]",
  async (_request: Request, context: RouteContext<"/staff/drawn-lessons/[lessonId]">) =>
    staffResponse(await getStaffDrawnLesson(() => context.params)),
);
