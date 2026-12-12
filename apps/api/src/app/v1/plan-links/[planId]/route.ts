import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { planLinkPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathLink } from "@zoonk/core/plans/get-plan-link";
import { NextResponse } from "next/server";

async function readPlanLink(_request: Request, context: RouteContext<"/v1/plan-links/[planId]">) {
  const path = await readPathParams(context, planLinkPathParamsSchema);

  const result = await getPathLink(path.planId);

  return result.status === "ready"
    ? NextResponse.json(
        { copyGoalId: result.copyGoalId, outline: result.outline, owner: result.owner },
        { headers: { "X-Robots-Tag": "noindex" } },
      )
    : errors.notFound();
}

export const GET = withApiErrorBoundary("/v1/plan-links/[planId]", readPlanLink);
