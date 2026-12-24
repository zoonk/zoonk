import { db, tables } from "@zoonk/db";
import { type PathGoalCreateInput } from "../goals/goal-path-contract";
import { getSession } from "../users/get-session";
import { createPathOnboardingGoals } from "../view-models/onboarding/create-onboarding-goals";

/**
 * Confirms goals as the signed-in learner's card sends them: the drafts they name are saved first,
 * still being read, so a goal takes nothing from a reading.
 */
export async function confirmCardGoals(input: PathGoalCreateInput) {
  const session = await getSession();
  const userId = session?.user.id ?? "";

  const draftIds = new Set(
    input.goals.flatMap(({ details }) =>
      typeof details?.onboardingId === "string" ? [details.onboardingId] : [],
    ),
  );

  if (draftIds.size > 0) {
    await db
      .insert(tables.onboardingDrafts)
      .values(
        [...draftIds].map((id) => ({ id, language: "en", prompt: "", timeZone: "UTC", userId })),
      )
      .onConflictDoNothing();
  }

  return createPathOnboardingGoals(input);
}
