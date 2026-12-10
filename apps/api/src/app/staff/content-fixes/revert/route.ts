import { withApiErrorBoundary } from "@/lib/api-handler";
import { proposeContentFixRevert } from "@zoonk/core/staff/content-fixes/propose-content-fix";
import { proposalResponse } from "../_utils/response";

export const POST = withApiErrorBoundary("/staff/content-fixes/revert", async (request: Request) =>
  proposalResponse(await proposeContentFixRevert(() => request.json())),
);
