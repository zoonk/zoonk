import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startGoalGeneration } from "@/lib/goal-content";
import { readGoalResponse } from "@/lib/goal-response";
import { planLinkPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError, planErrorCodes } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { planLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { startGoalFromPathLink } from "@zoonk/core/plans/start-goal-from-plan-link";
import { safeAsync } from "@zoonk/utils/error";
import { logError } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function startLinkedGoalGeneration(goal: Parameters<typeof startGoalGeneration>[0]["goal"]) {
  const { error } = await safeAsync(() => startGoalGeneration({ goal }));

  if (error) {
    logError("[planLinkGoals] The goal's run didn't start:", error);
  }
}

async function startFromLink(
  request: NextRequest,
  context: RouteContext<"/v1/plan-links/[planId]/goals">,
) {
  const [body, path] = await Promise.all([
    readBody(request, planLinkStartInputSchema),
    readPathParams(context, planLinkPathParamsSchema),
  ]);

  const { dailyMinutes: _day, studyDays: _days, studyTime: _time, targetDate, ...input } = body;

  const result = await startGoalFromPathLink({
    input: { ...input, targetDate: targetDate ?? undefined },
    planId: path.planId,
  });

  switch (result.status) {
    case "created":
      await startLinkedGoalGeneration(result.goal);
      return NextResponse.json(await readGoalResponse(result.goal), { status: CREATED });
    case "owner":
      return NextResponse.json(await readGoalResponse(result.goal));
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

export const POST = withApiErrorBoundary(startFromLink);
