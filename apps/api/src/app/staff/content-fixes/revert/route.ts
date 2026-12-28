import { withApiErrorBoundary } from "@/lib/api-handler";
import { proposeContentFixRevert } from "@zoonk/core/content-fixes/propose-content-fix-revert";
import { proposalResponse } from "../_utils/response";

export const POST = withApiErrorBoundary("/staff/content-fixes/revert", async (request: Request) =>
  proposalResponse(await proposeContentFixRevert(() => request.json())),
);
