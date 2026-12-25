import "server-only";
import { db, foundRow } from "@zoonk/db";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../cache/tags";
import { findOwnedGoal } from "../_utils/owned-goal";
import { writeLearnerChange } from "../_utils/write-learner-change";
import { changeFocusTestRecord } from "./_utils/focus-test-record";
import { type FocusTestControlsInput, type FocusTestSummary } from "./focus-test-contract";
import { readFocusTestSummary } from "./focus-test-summary";

export type FocusTestControlsResult =
  | { focusTest: FocusTestSummary; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" }
  | { status: "unavailable" };

/**
 * The learner's own switch on an exam goal's Focus test: Today's suggestion of it. `unavailable`:
 * the goal isn't an exam.
 */
export async function updateFocusTest({
  goalId,
  input,
}: {
  goalId: string;
  input: FocusTestControlsInput;
}): Promise<FocusTestControlsResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.kind !== "exam") {
    return { status: "unavailable" };
  }

  const at = new Date().toISOString();

  const dismissed = await writeLearnerChange({ userId }, async (tx) => {
    const { after, before } = await changeFocusTestRecord({
      change: (record) => ({
        ...record,
        ...(input.suggestion === "dismissed" && { dismissedAt: record.dismissedAt ?? at }),
      }),
      goalId,
      tx,
    });

    return before.dismissedAt === after.dismissedAt ? null : before;
  });

  if (dismissed) {
    trackTestEvents(goal, [
      {
        name: "Test Skipped",
        properties: {
          ...testEventContext(goal, {
            attemptId: dismissed.sitting?.id,
            questions: dismissed.sitting?.questions ?? dismissed.summary?.offerQuestions ?? null,
            test: "focus",
          }),
          row: "not_now",
        },
      },
    ]);
  }

  revalidateCacheTags([
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  ]);

  const saved = foundRow(
    await db.query.goals.findFirst({
      columns: { createdAt: true, details: true, kind: true, targetDate: true },
      where: { id: goalId },
    }),
  );

  const focusTest = readFocusTestSummary({ goal: saved });

  return focusTest ? { focusTest, status: "ready" } : { status: "unavailable" };
}
