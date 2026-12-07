import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readStoredUnderstanding } from "./_utils/goal-content-country";
import { type GoalDraft } from "./goal-contract";

export const GOAL_BREADTHS = ["field", "bounded"] as const;

export type GoalBreadth = (typeof GOAL_BREADTHS)[number];

export function readBreadth(value: unknown): GoalBreadth | undefined {
  return GOAL_BREADTHS.find((breadth) => breadth === value);
}

/**
 * How much a new learn goal asks for, as onboarding read the learner's words, or as the goal it
 * continues was read. The server keeps the reading, so a client can't send one: a goal from a card
 * it doesn't find stays a field, as goals were before the reading existed.
 */
export async function resolveNewGoalReading({
  courseStart,
  draft,
  keptReading,
  tx,
  userId,
}: {
  /** A goal started from a course follows that course. */
  courseStart?: { courseId: string };
  draft: GoalDraft;
  /** The reading a goal keeps from the goal it continues. */
  keptReading?: { breadth?: GoalBreadth; subjectIsDiscipline: boolean };
  tx: TransactionClient;
  userId: string;
}): Promise<{ breadth?: GoalBreadth; subjectIsDiscipline: boolean }> {
  if (courseStart || draft.kind !== "learn") {
    return { subjectIsDiscipline: false };
  }

  if (keptReading) {
    return keptReading;
  }

  const understood = await readStoredUnderstanding({ draft, tx, userId });

  if (!isJsonObject(understood)) {
    return { subjectIsDiscipline: false };
  }

  return {
    breadth: readBreadth(understood.breadth),
    subjectIsDiscipline: understood.subjectIsDiscipline === true,
  };
}
