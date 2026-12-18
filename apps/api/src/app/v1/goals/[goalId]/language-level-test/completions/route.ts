import { withApiErrorBoundary } from "@/lib/api-handler";
import { levelTestError } from "@/lib/level-test-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { finishLanguageLevelTest } from "@zoonk/core/language/level-test/finish-language-level-test";
import { finishLanguageLevelTestInputSchema } from "@zoonk/core/language/level-test/level-test-contract";
import { NextResponse } from "next/server";

async function finishLevelTest(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/language-level-test/completions">,
) {
  const [path, { attemptId }] = await Promise.all([
    readPathParams(context, goalPathParamsSchema),
    readBody(request, finishLanguageLevelTestInputSchema, { emptyBody: {} }),
  ]);

  const result = await finishLanguageLevelTest(path.goalId, attemptId);

  if (result.status !== "ready") {
    return levelTestError(result.status);
  }

  return NextResponse.json({
    levels: result.levels,
    onboardingMissions: result.onboardingMissions,
    result: result.result,
  });
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/language-level-test/completions",
  finishLevelTest,
);
