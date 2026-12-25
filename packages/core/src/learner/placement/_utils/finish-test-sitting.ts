import "server-only";
import { type Goal, foundRow } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type z } from "zod";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../../cache/tags";
import { settleAnsweredActivity } from "../../../stats/_utils/settle-answered-activity";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { loadPlacementPlan } from "../../_utils/goal-skill-graph";
import { unchanged, writeLearnerChange } from "../../_utils/write-learner-change";
import { readFocusTestRecord } from "../focus-test-state";
import { type placementFinishSchema } from "../placement-contract";
import { changeFocusTestRecord } from "./focus-test-record";
import { loadPlacementWithSummary } from "./load-placement-state";
import { SITTING_ANSWER_FILTER } from "./placement-answers";

type ClosedSitting = {
  answered: number;
  dontKnow: number;
  durationMs: number;
  end: z.infer<typeof placementFinishSchema>["end"];
  id: string;
  questions: number;
};

function getSittingEnd({
  answered,
  focusTest,
  questions,
}: {
  answered: number;
  focusTest: Awaited<ReturnType<typeof loadPlacementWithSummary>>["focusTest"];
  questions: number;
}): ClosedSitting["end"] {
  if (answered >= questions) {
    return "question_cap";
  }

  if (focusTest?.sittingOver) {
    return "material_exhausted";
  }

  return focusTest?.view.sitting?.hint === "manyUnknown" ? "unknown_streak" : "stopped";
}

/** Freeze the answers under the same lock as a submission, keeping the sitting until its plan is saved. */
export async function beginSittingCompletion({
  answered,
  goal,
  sittingId,
}: {
  answered?: number;
  goal: Pick<Goal, "id" | "userId">;
  sittingId: string;
}): Promise<string | null> {
  const { id: goalId, userId } = goal;

  return writeLearnerChange<string | null>({ userId }, async (tx) => {
    const current = foundRow(
      await tx.query.goals.findFirst({ columns: { details: true }, where: { id: goalId } }),
    );

    const sitting = readFocusTestRecord(current)?.sitting;

    if (sitting?.id !== sittingId) {
      return unchanged(null);
    }

    if (sitting.end) {
      return unchanged(answered === undefined || answered === sitting.answered ? sittingId : null);
    }

    const { focusTest } = await loadPlacementWithSummary({
      goalId,
      plan: await loadPlacementPlan(goalId, tx),
      tx,
      userId,
    });

    const count = focusTest?.view.sitting?.answered ?? sitting.answered;

    if (answered !== undefined && answered !== count) {
      return unchanged(null);
    }

    const end = getSittingEnd({ answered: count, focusTest, questions: sitting.questions });

    await changeFocusTestRecord({
      change: (record) => ({ ...record, sitting: { ...sitting, answered: count, end } }),
      goalId,
      tx,
    });

    return sittingId;
  });
}

/** Clear the finished sitting and credit its time and Energy in the same write, once. */
export async function closeTestSitting({
  goal,
  sittingId,
  timeZone,
}: {
  goal: Pick<Goal, "id" | "planRevealedAt" | "userId">;
  sittingId: string;
  timeZone: string;
}): Promise<ClosedSitting | null> {
  const { id: goalId, userId } = goal;

  const closed = await writeLearnerChange<ClosedSitting | null>({ userId }, async (tx) => {
    const { before } = await changeFocusTestRecord({
      change: (record) =>
        record.sitting?.id === sittingId && record.sitting.end
          ? { ...record, sitting: null }
          : record,
      goalId,
      tx,
    });

    if (before.sitting?.id !== sittingId || !before.sitting.end) {
      return unchanged(null);
    }

    const answers = await tx.query.attempts.findMany({
      columns: { answer: true, durationMs: true, isCorrect: true },
      where: { focusTestId: before.sitting.id, ...SITTING_ANSWER_FILTER, userId },
    });

    if (goal.planRevealedAt && answers.length > 0) {
      await settleAnsweredActivity(tx, {
        answers,
        contentIds: { focusTestId: before.sitting.id },
        goalId,
        lessonKind: "focusTest",
        lock: await getCompletionEnergyContext({ timeZone, transaction: tx, userId }),
        timeZone,
        userId,
      });
    }

    return {
      answered: answers.length,
      dontKnow: answers.filter(
        (given) => isJsonObject(given.answer) && given.answer.dontKnow === true,
      ).length,
      durationMs: answers.reduce((total, given) => total + given.durationMs, 0),
      end: before.sitting.end,
      id: before.sitting.id,
      questions: before.sitting.questions,
    };
  });

  if (!closed) {
    return null;
  }

  revalidateCacheTags([
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  ]);

  return closed;
}
