import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { planLinkPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathLink, getPlanLink } from "@zoonk/core/plans/get-plan-link";
import { NextResponse } from "next/server";

async function readPlanLink(_request: Request, context: RouteContext<"/v1/plan-links/[planId]">) {
  const path = await readPathParams(context, planLinkPathParamsSchema);

  const [result, previous] = await Promise.all([
    getPathLink(path.planId),
    getPlanLink(path.planId),
  ]);

  if (result.status !== "ready") {
    return errors.notFound();
  }

  return NextResponse.json(
    {
      ...(previous.status === "ready" && { dailyTimes: previous.dailyTimes }),
      outline: {
        ...(previous.status === "ready" && previous.outline),
        ...result.outline,
        phases: result.outline.phases.map((phase, index) => ({
          ...(previous.status === "ready" && previous.outline.phases[index]),
          ...phase,
        })),
      },
      owner: result.owner,
    },
    { headers: { "X-Robots-Tag": "noindex" } },
  );
}

export const GET = withApiErrorBoundary(readPlanLink);
