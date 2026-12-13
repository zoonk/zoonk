import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readDisputedTakeRecordingForStaff } from "@zoonk/core/spoken-takes/disputed-takes-staff";
import { loginRefusal } from "../../../content-fixes/_utils/response";

export const GET = withApiErrorBoundary(
  "/staff/disputed-takes/[takeId]/recording",
  async (_request: Request, context: RouteContext<"/staff/disputed-takes/[takeId]/recording">) => {
    const { takeId } = await context.params;
    const result = await readDisputedTakeRecordingForStaff(takeId);

    if (result.status === "notFound") {
      return errors.notFound("Recording not found");
    }

    if (result.status !== "ready") {
      return loginRefusal(result.status);
    }

    return new Response(result.stream, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": result.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
);
