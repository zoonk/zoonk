import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { getOnboardingMissions } from "@zoonk/core/onboarding-missions/get-onboarding-missions";
import { NextResponse } from "next/server";

async function readOnboardingMissions() {
  const result = await getOnboardingMissions();

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  return NextResponse.json({ onboardingMissions: result.onboardingMissions });
}

export const GET = withApiErrorBoundary("/v1/onboarding-missions", readOnboardingMissions);
