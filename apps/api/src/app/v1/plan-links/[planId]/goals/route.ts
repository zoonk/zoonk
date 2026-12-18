import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { prepareGoals } from "@/lib/goal-content";
import { toGoalStart } from "@/lib/goal-start";
import { planLinkPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError, planErrorCodes } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { startGoalFromPathLink } from "@zoonk/core/plans/start-goal-from-plan-link";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function startFromLink(
  request: NextRequest,
  context: RouteContext<"/v1/plan-links/[planId]/goals">,
) {
  const [body, path] = await Promise.all([
    readBody(request, pathLinkStartInputSchema),
    readPathParams(context, planLinkPathParamsSchema),
  ]);

  const result = await startGoalFromPathLink({ input: body, planId: path.planId });

  switch (result.status) {
    case "created":
      await prepareGoals([result.goal]);
      return NextResponse.json(toGoalStart(result), { status: CREATED });
    case "existing":
      await prepareGoals([result.goal]);
      return NextResponse.json(toGoalStart(result));
    case "owner":
      return NextResponse.json(toGoalStart(result));
    case "refused":
      return result.refusals[0] ? goalRefusedError(result.refusals[0].decision) : errors.internal();
    case "titleRequired":
      return createErrorResponse({
        code: planErrorCodes.planLinkTitleRequired,
        message: "This plan has no public subject; send a title for the new goal",
        status: httpStatus.unprocessableEntity,
      });
    case "notExam":
      return errors.unprocessableEntity("Only exam goals have an exam date");
    case "unauthorized":
      return errors.unauthorized();
    case "invalidReference":
    case "notFound":
      return errors.notFound();
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/plan-links/[planId]/goals", startFromLink);
