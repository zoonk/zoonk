import "server-only";
import { type Goal } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { type findActiveSubscription } from "../../auth/subscription";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { arePhaseChallengesRequired } from "./phase-challenge-access";

const FIRST_CALL_LEVEL = CEFR_LEVELS.indexOf("A2");

export async function isWeeklyCall({
  goal,
  readSubscription,
  userId,
}: {
  goal: Pick<Goal, "details" | "kind" | "targetLanguage">;
  readSubscription?: typeof findActiveSubscription;
  userId: string;
}): Promise<boolean> {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return false;
  }

  const [plus, level] = await Promise.all([
    arePhaseChallengesRequired({ goalKind: goal.kind, readSubscription, userId }),
    getSpeakingLevel({ goal, targetLanguage, userId }),
  ]);

  return plus && CEFR_LEVELS.indexOf(level) >= FIRST_CALL_LEVEL;
}
