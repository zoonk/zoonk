import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import {
  reviewFlagPathParamsSchema,
  reviewFlagRewriteRequestSchema,
} from "@/lib/openapi/schemas/review-flags";
import { readBody, readPathParams } from "@/lib/request-input";
import { staffWriteHoldResponse } from "@/lib/staff-approval";
import { startOnce } from "@/workflows/_shared/run-token";
import { flaggedContentWorkflow } from "@/workflows/review-flags/flagged-content-workflow";
import { approveReviewFlagRewrite } from "@zoonk/core/library/review-flags/review-flags-admin";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { NextResponse } from "next/server";

async function createReviewFlagRewrite(
  request: Request,
  context: RouteContext<"/v1/library/review-flags/[flagId]/rewrites">,
) {
  const path = await readPathParams(context, reviewFlagPathParamsSchema);

  const { approval } = await readBody(request, reviewFlagRewriteRequestSchema, { emptyBody: {} });

  const result = await approveReviewFlagRewrite({ approval, flagId: path.flagId });

  if (isStaffWriteHold(result)) {
    return staffWriteHoldResponse(result);
  }

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("Open review flag not found");
  }

  const runId = await startOnce(
    flaggedContentWorkflow,
    [{ flagIds: [result.flagId] }],
    `review-flag-rewrite:${result.flagId}`,
  );

  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary(
  "/v1/library/review-flags/[flagId]/rewrites",
  createReviewFlagRewrite,
);
