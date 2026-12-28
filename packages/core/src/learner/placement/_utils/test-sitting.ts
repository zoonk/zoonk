import { randomUUID } from "node:crypto";
import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { type AnalyticsEvent } from "../../../analytics/events";
import { testEventContext, testStartRow, trackTestEvents } from "../../../analytics/test-events";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../../cache/tags";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { loadLearnerBlueprint } from "../../../library/exams/words/learner-exam";
import { getPlanState } from "../../../plans/_utils/plan-context";
import { type PlanState } from "../../../plans/path/plan-state";
import { loadPlacementPlan } from "../../_utils/goal-skill-graph";
import { unchanged, writeLearnerChange } from "../../_utils/write-learner-change";
import { type SittingOffer } from "../focus-test-sitting";
import { readFocusTestRecord } from "../focus-test-state";
import { isPlacementSkipped } from "../placement-contract";
import { type OwnLevel } from "../placement-steps";
import { changeFocusTestRecord } from "./focus-test-record";
import { summaryInputsKey } from "./focus-test-setup";
import { loadPlacementWithSummary } from "./load-placement-state";

/**
 * Opens the sitting the offer promised; one already open stays as it is. A full test owes the
 * questions it has none of, and the first quick one those a plan build skipped for a learner who
 * passed placement by.
 */
export async function openTestSitting({
  focusChoiceAtStart,
  goal,
  hasResult,
  now,
  offer,
  planId,
  unwrittenSkillIds,
}: {
  focusChoiceAtStart: string | null;
  goal: Pick<Goal, "details" | "id" | "planRevealedAt" | "userId">;
  /** An earlier sitting has a result, so this one continues the test. */
  hasResult: boolean;
  now: Date;
  offer: Pick<SittingOffer, "kind" | "questions">;
  planId: string;
  /** Topics a full test asks that have no questions yet: its start owes them. */
  unwrittenSkillIds: readonly string[];
}): Promise<void> {
  const at = now.toISOString();

  const sitting = await writeLearnerChange(
    { lockPlanIds: [planId], userId: goal.userId },
    async (tx) => {
      const saved = await changeFocusTestRecord({
        change: (record) =>
          record.sitting
            ? record
            : {
                ...record,
                focusChoiceAtStart,
                sitting: {
                  answered: 0,
                  id: randomUUID(),
                  kind: offer.kind,
                  ...(unwrittenSkillIds.length > 0 && { preparing: [...unwrittenSkillIds] }),
                  questions: offer.questions,
                  sortsOptions: true,
                  startedAt: at,
                },
                startedAt: record.startedAt ?? at,
              },
        goalId: goal.id,
        tx,
      });

      if (saved.before.sitting) {
        return unchanged(null);
      }

      const owesQuick =
        offer.kind === "first" && saved.before.startedAt === null && isPlacementSkipped(goal);

      if (!owesQuick && unwrittenSkillIds.length === 0) {
        return saved.after.sitting;
      }

      foundRow(
        await tx
          .update(tables.plans)
          .set({ placementPreparedAt: null })
          .where(eq(tables.plans.goalId, goal.id))
          .returning({ id: tables.plans.id }),
      );

      await oweFollowUps({
        db: tx,
        followUps: [
          {
            input: {
              goalId: goal.id,
              ...(unwrittenSkillIds.length > 0 && { skillIds: [...unwrittenSkillIds] }),
              waitsForNotice: true,
            },
            kind: "preparePlacementItems",
          },
        ],
        userId: goal.userId,
      });

      return saved.after.sitting;
    },
  );

  if (!sitting) {
    return;
  }

  const properties = testEventContext(goal, {
    attemptId: sitting.id,
    questions: sitting.questions,
    test: "focus",
  });

  const pickedRow = sitting.kind === "continuation" ? "whole_course" : testStartRow(goal);

  const events: AnalyticsEvent[] = [
    {
      name: "Test Started",
      properties: { ...properties, resumed: false, row: hasResult ? "continue" : pickedRow },
    },
  ];

  if (hasResult) {
    events.unshift({
      name: "Test Continued",
      properties: { ...properties, from_part: 1, reason: "more_focus" },
    });
  }

  trackTestEvents(goal, events);
  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
}

type SummaryRead = {
  goalId: string;
  onlyFirst?: boolean;
  ownLevel?: OwnLevel | null;
  today?: Date;
  timeZone?: string;
  userId: string;
};

/** Call inside a transaction that holds the learner's lock, so the plan it counts is the committed one. */
async function keepTestSummary({
  onlyFirst = false,
  tx,
  ...read
}: SummaryRead & { tx: TransactionClient }) {
  const plan = await loadPlacementPlan(read.goalId, tx);
  const saved = await loadPlacementWithSummary({ ...read, plan, tx });
  const { focusTest, state } = saved;

  if (focusTest) {
    await changeFocusTestRecord({
      change: (record) => ({
        ...record,
        sitting:
          record.sitting && state.focusTest?.sitting
            ? { ...record.sitting, answered: state.focusTest.sitting.answered }
            : record.sitting,
        summary: onlyFirst && record.summary ? record.summary : focusTest.summary,
      }),
      goalId: read.goalId,
      tx,
    });
  }

  return saved;
}

/** Reads and keeps the summary under the learner's lock, so an earlier answer can't overwrite a later one. */
export async function saveTestSummary(read: SummaryRead) {
  const saved = await writeLearnerChange({ userId: read.userId }, (tx) =>
    keepTestSummary({ ...read, tx }),
  );

  revalidateCacheTags([getGoalsCacheTag(read.userId)]);
  return saved;
}

/**
 * Counts the saved summary again when what it was counted from changed. Call in a transaction that
 * holds the learner's lock, with the goal and plan as committed there.
 */
export async function keepSummaryCurrent({
  goal,
  plan: { graph, settings },
  tx,
}: {
  goal: Goal;
  plan: Pick<PlanState, "graph" | "settings">;
  tx: TransactionClient;
}): Promise<void> {
  const summary = readFocusTestRecord(goal)?.summary;

  if (!summary) {
    return;
  }

  const examBlueprint = await loadLearnerBlueprint(goal, tx);

  if (
    summary.inputsKey !== summaryInputsKey({ goal: { ...goal, examBlueprint }, graph, settings })
  ) {
    await keepTestSummary({ goalId: goal.id, tx, userId: goal.userId });
  }
}

/** `keepSummaryCurrent` for a write that has only the goal's id. */
export async function refreshTestSummary({
  goalId,
  tx,
}: {
  goalId: string;
  tx: TransactionClient;
}): Promise<void> {
  const goal = await tx.query.goals.findFirst({ where: { id: goalId } });

  if (!goal || !readFocusTestRecord(goal)?.summary) {
    return;
  }

  const plan = foundRow(
    await tx.query.plans.findFirst({ columns: { graph: true, settings: true }, where: { goalId } }),
  );

  await keepSummaryCurrent({ goal, plan: getPlanState({ goal, plan }), tx });
}

/** `refreshTestSummary` in a transaction of its own under the learner's lock; none for a goal read with no summary. */
export async function refreshGoalTestSummary(
  goal: Pick<Goal, "details" | "id" | "userId">,
): Promise<void> {
  if (readFocusTestRecord(goal)?.summary) {
    await writeLearnerChange({ userId: goal.userId }, (tx) =>
      refreshTestSummary({ goalId: goal.id, tx }),
    );
  }
}
