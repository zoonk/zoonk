import { errors } from "@/lib/api-errors";
import { type OnboardingSkipResult } from "@zoonk/core/onboarding-missions/skip-onboarding-missions";
import { NextResponse } from "next/server";

export function toSkipResponse(result: OnboardingSkipResult) {
  if (result.status !== "ready") {
    return result.status === "ended"
      ? errors.conflict("The onboarding missions already ended")
      : errors.unauthorized();
  }

  return NextResponse.json({ onboardingMissions: result.onboardingMissions });
}
