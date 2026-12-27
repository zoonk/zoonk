import { withApiErrorBoundary } from "@/lib/api-handler";
import { markDrawnLessonGood } from "@zoonk/core/staff/drawn-lesson";
import { staffResponse } from "../../../_utils/response";

export const POST = withApiErrorBoundary(
  "/staff/drawn-lessons/[lessonId]/good",
  async (_request: Request, context: RouteContext<"/staff/drawn-lessons/[lessonId]/good">) =>
    staffResponse(await markDrawnLessonGood(() => context.params)),
);
