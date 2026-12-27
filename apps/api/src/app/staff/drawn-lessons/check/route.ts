import { withApiErrorBoundary } from "@/lib/api-handler";
import { checkStaffDrawnLesson } from "@zoonk/core/staff/drawn-lesson";
import { staffResponse } from "../../_utils/response";

export const POST = withApiErrorBoundary("/staff/drawn-lessons/check", async (request: Request) =>
  staffResponse(await checkStaffDrawnLesson(() => request.json())),
);
