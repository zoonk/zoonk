import "server-only";
import { type Goal } from "@zoonk/db";
import { readDuePronunciation } from "../../../learner/facts/due-pronunciation";

export async function hasPronunciationDue(goal: Goal): Promise<boolean> {
  if (goal.kind !== "language" || !goal.targetLanguage) {
    return false;
  }

  return (await readDuePronunciation(goal.userId, goal.targetLanguage)) !== null;
}
