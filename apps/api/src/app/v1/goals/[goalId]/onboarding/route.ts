import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { onboardingQuerySchema } from "@/lib/openapi/schemas/onboarding";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { NextResponse } from "next/server";

async function getGoalOnboarding(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/onboarding">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);
  const { tailor } = readQueryParams(request, onboardingQuerySchema);

  const input = {
    goalId: path.goalId,
    locale: getLocaleFromRequest({ acceptLanguage: request.headers.get("accept-language") }),
    tailor: tailor === "true",
  };

  const result = await getPathOnboarding(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound();
  }

  return NextResponse.json(result.onboarding);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/onboarding", getGoalOnboarding);
