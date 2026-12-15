import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import { type Course, type Goal, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { readStoredUnderstanding } from "./_utils/goal-content-country";
import { type GoalDraft } from "./goal-contract";

export const GOAL_BREADTHS = ["field", "bounded"] as const;

export type GoalBreadth = (typeof GOAL_BREADTHS)[number];

export type GoalReading = Pick<Goal, "subjectIsDiscipline"> & { breadth?: GoalBreadth };

const PURPOSES = ["overview", "deep", "work", "careerChange", "refresh"] as const;

export function readGoalPurpose(value: unknown) {
  return PURPOSES.find((purpose) => purpose === value);
}

export function isWiderField(
  goal: Pick<Goal, "details" | "kind" | "productId">,
  course: Pick<Course, "format" | "productId" | "targetLanguage" | "visibility">,
): boolean {
  return (
    goal.kind === "learn" &&
    goal.productId === null &&
    course.productId === null &&
    isJsonObject(goal.details) &&
    buildsBoundedPath({
      breadth: readBreadth(goal.details.breadth),
      goalKind: goal.kind,
      purpose: readGoalPurpose(goal.details.purpose),
    }) &&
    course.visibility === "public" &&
    !course.targetLanguage &&
    ["coding", "core", "instrument", "practical"].includes(course.format)
  );
}

export function readBreadth(value: unknown): GoalBreadth | undefined {
  return GOAL_BREADTHS.find((breadth) => breadth === value);
}

/**
 * A new learn goal takes its reading from onboarding, a continued goal or a linked plan. The
 * server supplies the reading so a client can't send one.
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
  keptReading?: GoalReading;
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
