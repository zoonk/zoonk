import { db, tables } from "@zoonk/db";
import { createPathGoals } from "../goals/create-goals";
import { type GoalCreateInput } from "../goals/goal-contract";
import { getSession } from "../users/get-session";

/**
 * Confirms goals as the signed-in learner's card sends them: the drafts they name are saved first,
 * still being read, so a goal takes nothing from a reading.
 */
export async function confirmCardGoals(input: GoalCreateInput) {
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

  return createPathGoals(input);
}
