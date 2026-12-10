import { withApiErrorBoundary } from "@/lib/api-handler";
import { readClipAuditProposal } from "@zoonk/core/staff/clip-audit-proposals";
import { staffResponse } from "../../../../_utils/response";

type Context = RouteContext<"/staff/audit-clips/[jobId]/proposals/[page]">;

export const GET = withApiErrorBoundary(
  "/staff/audit-clips/[jobId]/proposals/[page]",
  async (_request: Request, context: Context) =>
    staffResponse(await readClipAuditProposal(() => context.params)),
);
