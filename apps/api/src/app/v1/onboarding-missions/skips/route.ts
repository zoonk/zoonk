import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { onboardingMissionSkipsInputSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { skipOnboardingMissions } from "@zoonk/core/onboarding-missions/skip-onboarding-missions";
import { toSkipResponse } from "../_utils/skip-response";

async function skip(request: Request) {
  const body = await readBody(request, onboardingMissionSkipsInputSchema);
  return toSkipResponse(await skipOnboardingMissions(body));
}

export const POST = withApiErrorBoundary("/v1/onboarding-missions/skips", skip);
