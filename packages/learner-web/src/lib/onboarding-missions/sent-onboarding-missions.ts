import { onboardingMissionsSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";

/** The onboarding missions a write answered with, naming those it finished; none when it sent none. */
export const sentOnboardingMissionsSchema = onboardingMissionsSchema.nullable().default(null);
