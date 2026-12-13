import { withApiErrorBoundary } from "@/lib/api-handler";
import { proposeContentFix } from "@zoonk/core/staff/content-fixes/propose-content-fix";
import { proposalResponse } from "./_utils/response";

export const POST = withApiErrorBoundary("/staff/content-fixes", async (request: Request) =>
  proposalResponse(await proposeContentFix(() => request.json())),
);
