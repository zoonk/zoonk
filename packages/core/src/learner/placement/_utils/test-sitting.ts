import { randomUUID } from "node:crypto";
import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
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
 * Opens the sitting the offer promised; one already open stays as it is. The first start also
 * owes the questions a plan build skipped for a learner who passed placement by.
 */
export async function openTestSitting({
  focusChoiceAtStart,
  goal,
  now,
  offer,
  planId,
}: {
  focusChoiceAtStart: string | null;
  goal: Pick<Goal, "details" | "id" | "planRevealedAt" | "userId">;
  now: Date;
  offer: Pick<SittingOffer, "kind" | "questions">;
  planId: string;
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
                ...(offer.kind === "continuation" &&
                  record.summary && {
                    previousSuggestion: record.summary.suggested.flatMap(({ areas }) => areas),
                  }),
                focusChoiceAtStart,
                sitting: {
                  answered: 0,
                  id: randomUUID(),
                  kind: offer.kind,
                  questions: offer.questions,
                  sortsOptions: true,
                },
                startedAt: record.startedAt ?? at,
              },
        goalId: goal.id,
        tx,
      });

      if (saved.before.sitting) {
        return unchanged(null);
      }

      if (saved.before.startedAt !== null || !isPlacementSkipped(goal)) {
        return saved.after.sitting;
      }

      await tx.plan.update({ data: { placementPreparedAt: null }, where: { goalId: goal.id } });

      await oweFollowUps({
        db: tx,
        followUps: [
          { input: { goalId: goal.id, waitsForNotice: true }, kind: "preparePlacementItems" },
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

  const continuation = sitting.kind === "continuation";

  const events: AnalyticsEvent[] = [
    {
      name: "Test Started",
      properties: {
        ...properties,
        resumed: false,
        row: continuation ? "continue" : testStartRow(goal),
      },
    },
  ];

  if (continuation) {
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

  const examBlueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint(
        { examBlueprintId: goal.examBlueprintId, language: goal.language },
        tx,
      )
    : null;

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
  const goal = await tx.goal.findUnique({ where: { id: goalId } });

  if (!goal || !readFocusTestRecord(goal)?.summary) {
    return;
  }

  const plan = await tx.plan.findUniqueOrThrow({
    select: { graph: true, settings: true },
    where: { goalId },
  });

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
