import { acceptedGeneration } from "@/lib/accepted-generation";
import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { serializePathChange } from "@/lib/path-change-response";
import { planChangeInvalid } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { startSetupLessonWriting } from "@/lib/setup-lesson-writing";
import { choosePlanTools } from "@zoonk/core/plans/choose-plan-tools";
import { planToolChoiceInputSchema } from "@zoonk/core/plans/plan-tool-choice-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createToolChoice(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/tool-choices">,
) {
  const [body, path] = await Promise.all([
    readBody(request, planToolChoiceInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await choosePlanTools({ goalId: path.goalId, input: body });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status === "preparing") {
    return acceptedGeneration(await startSetupLessonWriting(result.writing));
  }

  if (result.status !== "applied") {
    return accessError(result.status);
  }

  return NextResponse.json({
    change: result.change && serializePathChange(result.change),
    status: result.status,
  });
}

export const POST = withApiErrorBoundary(createToolChoice);
