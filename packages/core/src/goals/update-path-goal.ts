import "server-only";
import { type Goal, db, foundRow } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getLearningProfileCacheTag,
} from "../cache/tags";
import { type AllowanceLimit } from "../entitlements/contract";
import { findOwnedGoal, getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { fromIsoDate, toIsoDate } from "../plans/path/plan-date";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { assertTargetDates } from "../plans/target-date-range";
import { saveMetadataInTransaction, validateRegionAndCountry } from "./_utils/goal-metadata";
import { readGoalPathView } from "./_utils/goal-path-view";
import { refuseOverLimit } from "./_utils/goal-status";
import { findActiveGoalId, loadGoalViews } from "./_utils/goal-view";
import { trackGoalReached } from "./_utils/track-goal-reached";
import { type GoalUpdateInput, type GoalView, goalUpdateInputSchema } from "./goal-contract";

export type PathGoalUpdateResult =
  | { error: "notExam"; status: "invalid" }
  | { limit: AllowanceLimit; status: "limitReached" }
  | { status: "countryNotOffered" | "notFound" | "regionNotOffered" | "unauthorized" }
  | { goal: GoalView; status: "updated" };

async function savePathGoalMetadata({
  goal,
  input,
  planInputs,
}: {
  goal: Goal;
  input: GoalUpdateInput;
  planInputs: boolean;
}) {
  return writeLearnerChange({ planInputs, userId: goal.userId }, async (tx) => {
    const current = foundRow(
      await tx.query.goals.findFirst({ where: { id: goal.id, userId: goal.userId } }),
    );

    const today = getDateInTimeZone({
      date: new Date(),
      timeZone: getAnswerTimeZone({ goal: current, timeZone: input.timeZone }),
    });

    assertTargetDates({
      latestOnly: true,
      targets: [
        {
          current: current.targetDate ? toIsoDate(current.targetDate) : null,
          path: ["targetDate"],
          targetDate: input.targetDate,
        },
      ],
      today: toIsoDate(today),
    });

    const saved = await saveMetadataInTransaction(tx, {
      examDate: input.targetDate ? fromIsoDate(input.targetDate) : undefined,
      goal: current,
      input,
      userId: goal.userId,
    });

    return saved.changed ? saved : unchanged(saved);
  });
}

export async function updatePathGoal({
  goalId,
  input,
}: {
  goalId: string;
  input: GoalUpdateInput;
}): Promise<PathGoalUpdateResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const parsed = goalUpdateInputSchema.safeParse(input);

  if (!parsed.success || (input.targetDate !== undefined && goal.kind !== "exam")) {
    return { error: "notExam", status: "invalid" };
  }

  const invalid = validateRegionAndCountry({ goal, input: parsed.data });

  if (invalid) {
    return { status: invalid };
  }

  const planInputs =
    input.contentCountry !== undefined ||
    input.details !== undefined ||
    input.status !== undefined ||
    input.targetDate !== undefined ||
    input.timeZone !== undefined;

  const saved = await savePathGoalMetadata({ goal, input: parsed.data, planInputs }).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- refuseOverLimit answers the goal limit and rethrows every other failure.
    refuseOverLimit,
  );

  if ("status" in saved) {
    return saved;
  }

  if (saved.goal.status === "active" && planInputs) {
    await refreshGoalPath({ goalId, keepsOpenUndo: true, onConflict: "yield" });
  }

  if (saved.completed) {
    trackGoalReached(saved.goal);
  }

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
    getLearnerModelCacheTag(userId),
  ]);

  const [view] = await loadGoalViews({
    activeGoalId: await findActiveGoalId(userId, undefined, db, goal.organizationId),
    goals: [saved.goal],
  });

  return view ? { goal: await readGoalPathView(view), status: "updated" } : { status: "notFound" };
}
