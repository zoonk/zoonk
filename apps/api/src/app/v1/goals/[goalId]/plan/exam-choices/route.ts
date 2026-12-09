import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangeInvalid } from "@/lib/plan-errors";
import { readPathChangeResponse } from "@/lib/plan-path-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { choosePathExamOption } from "@zoonk/core/exams/choices/choose-exam-option";
import { examChoiceInputSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createExamChoice(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/exam-choices">,
) {
  const [body, path] = await Promise.all([
    readBody(request, examChoiceInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await choosePathExamOption({ goalId: path.goalId, input: body });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status !== "applied") {
    return accessError(result.status);
  }

  return NextResponse.json({
    change: await readPathChangeResponse(path.goalId, result.change),
    status: result.status,
  });
}

export const POST = withApiErrorBoundary(createExamChoice);
