import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mergeGoalResponse } from "@/lib/goal-response";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import {
  getOnboarding,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { NextResponse } from "next/server";

async function getGoalOnboarding(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/onboarding">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const input = {
    goalId: path.goalId,
    locale: getLocaleFromRequest({ acceptLanguage: request.headers.get("accept-language") }),
  };

  const [result, previous] = await Promise.all([getPathOnboarding(input), getOnboarding(input)]);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound();
  }

  const legacy = previous.status === "ready" ? previous.onboarding : undefined;

  return NextResponse.json({
    ...legacy,
    ...result.onboarding,
    goal: mergeGoalResponse(result.onboarding.goal, legacy?.goal),
  });
}

export const GET = withApiErrorBoundary(getGoalOnboarding);
