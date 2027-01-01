import "server-only";
import { type Goal, type TransactionClient, db, foundRow } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type z } from "zod";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
} from "../../../cache/tags";
import { focusTestReceipt } from "../../../plans/_utils/test-out-receipt";
import { recordTestOutChange } from "../../../plans/record-test-out-change";
import { settleAnsweredActivity } from "../../../stats/_utils/settle-answered-activity";
import { getCompletionEnergyContext } from "../../../stats/completion-energy";
import { loadPlacementPlan } from "../../_utils/goal-skill-graph";
import { unchanged, writeLearnerChange } from "../../_utils/write-learner-change";
import { readFocusTestRecord } from "../focus-test-state";
import { type placementFinishSchema } from "../placement-contract";
import { applyCourseStart } from "./course-start-items";
import { changeFocusTestRecord } from "./focus-test-record";
import { loadPlacementWithSummary } from "./load-placement-state";
import { SITTING_ANSWER_FILTER } from "./placement-answers";

export type ClosedSitting = {
  answered: number;
  dontKnow: number;
  durationMs: number;
  end: z.infer<typeof placementFinishSchema>["end"];
  id: string;
  /** Lessons a full test's answers left out, until practice says otherwise. */
  lessonsSkipped: number;
  testedOutPlanItemIds: string[];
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

/** A full test's topics leave the plan the way a course test's do: practice checks them later. */
async function skipShownLessons({
  goalId,
  sittingId,
  timeZone,
  tx,
  userId,
}: {
  goalId: string;
  sittingId: string;
  timeZone: string;
  tx: TransactionClient;
  userId: string;
}): Promise<Pick<ClosedSitting, "lessonsSkipped" | "testedOutPlanItemIds">> {
  const plan = await loadPlacementPlan(goalId, tx);
  const { focusTest } = await loadPlacementWithSummary({ goalId, plan, tx, userId });

  if (focusTest?.sittingId !== sittingId || focusTest.shownSkillIds.length === 0) {
    return { lessonsSkipped: 0, testedOutPlanItemIds: [] };
  }

  const now = new Date();
  const startedPastSkillIds = focusTest.shownSkillIds;
  const lineSkillIds = plan.skills.map((skill) => skill.id);

  const { partLessonsSkipped, testedOutPlanItemIds } = await applyCourseStart({
    goalId,
    lineSkillIds,
    now,
    startedPastSkillIds,
    tx,
  });

  await recordTestOutChange({
    goalId,
    itemIds: testedOutPlanItemIds,
    lineSkillIds,
    now,
    receipt: focusTestReceipt(sittingId),
    startedPastSkillIds,
    timeZone,
    tx,
    userId,
  });

  return { lessonsSkipped: partLessonsSkipped, testedOutPlanItemIds };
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

  const observed = foundRow(
    await db.query.goals.findFirst({ columns: { details: true }, where: { id: goalId } }),
  );

  // Its lessons leave the plan, which every writer locks before the learner.
  const planInputs = readFocusTestRecord(observed)?.sitting?.kind === "continuation";

  const closed = await writeLearnerChange<ClosedSitting | null>(
    { planInputs, userId },
    async (tx) => {
      const skipped = planInputs
        ? await skipShownLessons({ goalId, sittingId, timeZone, tx, userId })
        : { lessonsSkipped: 0, testedOutPlanItemIds: [] };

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
        ...skipped,
      };
    },
  );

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
