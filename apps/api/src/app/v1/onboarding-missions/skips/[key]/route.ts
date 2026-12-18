import { withApiErrorBoundary } from "@/lib/api-handler";
import { readPathParams } from "@/lib/request-input";
import { onboardingSkipKeySchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { restoreOnboardingMissionSkip } from "@zoonk/core/onboarding-missions/skip-onboarding-missions";
import { z } from "zod";
import { toSkipResponse } from "../../_utils/skip-response";

async function restore(
  _request: Request,
  context: RouteContext<"/v1/onboarding-missions/skips/[key]">,
) {
  const { key } = await readPathParams(context, z.object({ key: onboardingSkipKeySchema }));
  return toSkipResponse(await restoreOnboardingMissionSkip({ key }));
}

export const DELETE = withApiErrorBoundary("/v1/onboarding-missions/skips/[key]", restore);
