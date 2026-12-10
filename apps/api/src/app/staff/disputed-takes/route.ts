import { withApiErrorBoundary } from "@/lib/api-handler";
import { listLabeledDisputedTakesForStaff } from "@zoonk/core/spoken-takes/disputed-takes-staff";
import { staffResponse } from "../_utils/response";

/** Labeled disputed takes for the grader eval; `?cursor=` is the previous page's `nextCursor`. */
export const GET = withApiErrorBoundary("/staff/disputed-takes", async (request: Request) => {
  const cursor = new URL(request.url).searchParams.get("cursor");

  return staffResponse(
    await listLabeledDisputedTakesForStaff(() => Promise.resolve(cursor ? { cursor } : {})),
  );
});
