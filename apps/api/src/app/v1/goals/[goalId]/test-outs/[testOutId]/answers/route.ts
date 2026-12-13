import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalTestOutPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { answerTestOut } from "@zoonk/core/learner/test-out/answer-test-out";
import { testOutAnswerInputSchema } from "@zoonk/core/learner/test-out/test-out-contract";
import { NextResponse } from "next/server";

async function answerTestOutRoute(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/test-outs/[testOutId]/answers">,
) {
  const [path, input] = await Promise.all([
    readPathParams(context, goalTestOutPathParamsSchema),
    readBody(request, testOutAnswerInputSchema),
  ]);

  const result = await answerTestOut({ ...path, input });

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls({ ...result.testOut, generationId: null }))
    : learnerAccessError(result.status);
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/test-outs/[testOutId]/answers",
  answerTestOutRoute,
);
