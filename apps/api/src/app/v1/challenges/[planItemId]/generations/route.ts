import { acceptedGeneration } from "@/lib/accepted-generation";
import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { plusRequiredError, usageDecisionError } from "@/lib/lesson-player-errors";
import { challengePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  challengeQuestionsWorkflow,
  getChallengeQuestionsToken,
} from "@/workflows/goals/challenge-questions-workflow";
import { requestChallengeQuestions } from "@zoonk/core/checkpoints/challenge-questions";
import { NextResponse } from "next/server";

async function createChallengeGeneration(
  _request: Request,
  context: RouteContext<"/v1/challenges/[planItemId]/generations">,
) {
  const path = await readPathParams(context, challengePathParamsSchema);

  const result = await requestChallengeQuestions(path);

  if (result.status === "unauthorized" || result.status === "notFound") {
    return accessError(result.status);
  }

  if (result.status === "refused") {
    return usageDecisionError(result.decision);
  }

  if (result.status === "plusRequired") {
    return plusRequiredError();
  }

  if (result.status === "ready") {
    return NextResponse.json({ generationId: null, status: "ready" });
  }

  const generationId = await startOnce(
    challengeQuestionsWorkflow,
    [
      {
        analytics: result.analytics,
        claim: result.claim,
        goalId: result.analytics.goalId,
        key: result.key,
        later: false,
        quickFormat: result.quickFormat,
        writes: result.writes,
      },
    ],
    getChallengeQuestionsToken(result),
  );

  return acceptedGeneration(generationId);
}

export const POST = withApiErrorBoundary(
  "/v1/challenges/[planItemId]/generations",
  createChallengeGeneration,
);
