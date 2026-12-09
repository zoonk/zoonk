import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startGoalWork } from "@/lib/goal-content";
import { mergeGoalResponse } from "@/lib/goal-response";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { profileQuestionError } from "@/lib/profile-question-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import {
  getOnboarding,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";
import { onboardingAnswerInputSchema } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { type NextRequest, NextResponse } from "next/server";

async function createOnboardingAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/onboarding/answers">,
) {
  const [body, path] = await Promise.all([
    readBody(request, onboardingAnswerInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const input =
    body.question === "targetDate"
      ? body.targetDate && { question: body.question, targetDate: body.targetDate }
      : body;

  if (!input || input.question === "schedule") {
    return errors.unprocessableEntity("This answer can't be applied to the goal");
  }

  const result = await answerPathOnboardingQuestion({
    goalId: path.goalId,
    input,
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

  if (result.movedTo?.created) {
    await startGoalWork([result.movedTo.goal]);
  }

  const goalId = result.movedTo?.goal.id ?? path.goalId;

  const read = {
    goalId,
    locale: getLocaleFromRequest({ acceptLanguage: request.headers.get("accept-language") }),
  };

  const [current, previous] = await Promise.all([getPathOnboarding(read), getOnboarding(read)]);

  if (current.status !== "ready") {
    return errors.notFound();
  }

  const legacy = previous.status === "ready" ? previous.onboarding : undefined;

  return NextResponse.json({
    ...legacy,
    ...current.onboarding,
    goal: mergeGoalResponse(current.onboarding.goal, legacy?.goal),
  });
}

export const POST = withApiErrorBoundary(createOnboardingAnswer);
