import "server-only";
import { type Goal, db } from "@zoonk/db";
import { parsePlanSettings } from "../../plans/path/plan-state";
import { findLearnerLanguageGoal } from "../_utils/language-goal";
import { type LanguageActivityType } from "./language-activities";

async function readSkippedActivities(goalId: string): Promise<LanguageActivityType[] | null> {
  const plan = await db.query.plans.findFirst({ columns: { settings: true }, where: { goalId } });
  return plan ? parsePlanSettings(plan.settings).skippedActivities : null;
}

/** Null when no plan of the learner's covers the language, so nothing leaves its lessons' screens out. */
export async function loadSkippedActivities({
  activeGoal,
  targetLanguage,
  userId,
}: {
  activeGoal?: Goal | null;
  targetLanguage: string;
  userId: string;
}): Promise<LanguageActivityType[] | null> {
  const goal = await findLearnerLanguageGoal({ activeGoal, targetLanguage, userId });
  return goal ? readSkippedActivities(goal.id) : null;
}
