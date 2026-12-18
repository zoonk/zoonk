import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { prepareGoals } from "@/lib/goal-content";
import { onboardingQuerySchema } from "@/lib/openapi/schemas/onboarding";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { profileQuestionError } from "@/lib/profile-question-errors";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { pathOnboardingAnswerInputSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { type NextRequest, NextResponse } from "next/server";

async function createOnboardingAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/onboarding/answers">,
) {
  const [body, path] = await Promise.all([
    readBody(request, pathOnboardingAnswerInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const { tailor } = readQueryParams(request, onboardingQuerySchema);

  const result = await answerPathOnboardingQuestion({
    goalId: path.goalId,
    input: body,
    locale: getLocaleFromRequest({ acceptLanguage: request.headers.get("accept-language") }),
  });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound();
  }

  if (result.status === "invalid") {
    return errors.unprocessableEntity("This answer can't be applied to the goal");
  }

  if (result.status === "memoryOff" || result.status === "consentRequired") {
    return profileQuestionError(result.status);
  }

  const goalId = result.movedTo?.id ?? path.goalId;

  // Starts an exam goal this answer made, and a goal whose own request ended before its run did.
  await prepareGoals([{ id: goalId }]);

  const read = {
    goalId,
    locale: getLocaleFromRequest({ acceptLanguage: request.headers.get("accept-language") }),
    tailor: tailor === "true",
  };

  const current = await getPathOnboarding(read);

  if (current.status !== "ready") {
    return errors.notFound();
  }

  return NextResponse.json({
    ...current.onboarding,
    onboardingMissions: result.onboardingMissions,
  });
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/onboarding/answers",
  createOnboardingAnswer,
);
