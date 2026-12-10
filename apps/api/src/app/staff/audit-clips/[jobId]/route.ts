import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readClipAudit, resumeClipAudit } from "@zoonk/core/staff/clip-audit-jobs";
import { NextResponse } from "next/server";
import { staffResponse } from "../../_utils/response";
import { loginRefusal } from "../../content-fixes/_utils/response";
import { runClipAuditLanes } from "../_utils/run-lanes";

type Context = RouteContext<"/staff/audit-clips/[jobId]">;

export const GET = withApiErrorBoundary(
  "/staff/audit-clips/[jobId]",
  async (_request: Request, context: Context) =>
    staffResponse(await readClipAudit(() => context.params)),
);

export const POST = withApiErrorBoundary(
  "/staff/audit-clips/[jobId]",
  async (_request: Request, context: Context) => {
    const result = await resumeClipAudit(() => context.params);

    switch (result.status) {
      case "resumed":
        await runClipAuditLanes(result.job.id);
        return NextResponse.json({ job: result.job });
      case "unauthorized":
      case "forbidden":
      case "missingScope":
        return loginRefusal(result.status);
      case "invalid":
        return errors.badRequest(result.message);
      case "notFound":
        return errors.notFound(result.message);
      default:
        return result satisfies never;
    }
  },
);
