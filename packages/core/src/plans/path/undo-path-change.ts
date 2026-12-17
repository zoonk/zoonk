import "server-only";
import { type PlanChange, prisma } from "@zoonk/db";
import { type TestEventContext } from "../../analytics/test-event-catalog";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { forgetAssumedSkills, loadPlanItemSkillIds } from "../../learner/_utils/known-skills";
import { findOldTestFocus, keepTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { readFocusTestRecord } from "../../learner/placement/focus-test-state";
import { FOCUS_TEST_SOURCE } from "../../plans/plan-change-sources";
import { replacePreparedSet } from "../../sets/_utils/open-set";
import { parsePlanChangePayload, toPlanChangePayload } from "../_utils/plan-change-payload";
import { type ContextPlanItem, type PlanContext } from "../_utils/plan-context";
import { type PlanSnapshot } from "../_utils/plan-snapshot";
import { canRestore, loadPlanSnapshot } from "../_utils/restore-plan";
import { findLessonFinishes } from "../_utils/save-plan-items";
import { undoTestOutResult } from "../_utils/undo-test-out-result";
import { toUndone } from "../_utils/undone-change-state";
import { PlanConflictError } from "../plan-conflict";
import { type PlanOperation } from "../plan-contract";
import { commitPath } from "./commit-path";
import { computePath } from "./compute-path";
import { type OnPathLessonStates } from "./open-lesson-states";
import { isPathProposal } from "./path-operations";
import { type PlanState } from "./plan-state";
import { getMockTurnId } from "./study-operations";

function restorePathStatuses({
  context,
  payload,
  snapshot,
}: {
  context: PlanContext;
  payload: ReturnType<typeof parsePlanChangePayload>;
  snapshot: PlanSnapshot;
}): ContextPlanItem[] {
  const saved = new Map(snapshot.items.map((item) => [item.id, item]));
  const learned = new Set(payload.planItemIds);

  const restored = new Map(
    context.items.map((item) => {
      const prior = item.status === "done" ? undefined : saved.get(item.id);
      return [item.id, prior ? { ...prior, phase: item.phase, position: item.position } : item];
    }),
  );

  snapshot.items.forEach((item) => {
    if (!restored.has(item.id)) {
      restored.set(item.id, item);
    }
  });

  return [...restored.values()].map((item) =>
    item.status === "testedOut" && learned.has(item.id)
      ? { ...item, completedAt: null, status: "todo" }
      : item,
  );
}

async function restoreTestedOutItems({
  context,
  itemIds,
  snapshot,
}: {
  context: PlanContext;
  itemIds: readonly string[];
  snapshot: PlanSnapshot;
}): Promise<ContextPlanItem[]> {
  const restored = new Map(context.items.map((item) => [item.id, item]));
  const prior = new Map(snapshot.items.map((item) => [item.id, item]));

  const skipped = itemIds.flatMap((id) => {
    const item = restored.get(id) ?? prior.get(id);
    return item?.status === "testedOut" ? [item] : [];
  });

  const finished = await findLessonFinishes({
    lessonIds: skipped.flatMap((item) => item.lessonId ?? []),
    planId: context.plan.id,
    tx: prisma,
  });

  for (const item of skipped) {
    const completedAt = finished.get(item.lessonId ?? "") ?? null;
    restored.set(item.id, { ...item, completedAt, status: completedAt ? "done" : "todo" });
  }

  return [...restored.values()];
}

/**
 * The mocks a learner dated move on their own after the change (one taken, skipped or moved), so
 * undoing keeps them as they are now, less the unstarted ones the undone change dated, plus the
 * ones it took out or replaced.
 */
function keepLiveTurns({
  live,
  operations,
  restored,
}: {
  live: PlanState;
  operations: readonly PlanOperation[];
  restored: PlanState;
}): PlanState {
  const added = new Set(
    operations.flatMap((operation) =>
      operation.kind === "addMockTurns" ? operation.turns.map((turn) => getMockTurnId(turn)) : [],
    ),
  );

  // A dated mock whose sitting started stays, even when the change that dated it is undone.
  const kept = live.settings.mocks.turns.filter((turn) => turn.blockId || !added.has(turn.id));

  // Dating a day replaces its unstarted mock, and taking a day out removes it: undoing either
  // brings back the mock that day had, unless the day holds one now.
  const touched = new Set(
    operations.flatMap((operation) => {
      if (operation.kind === "addMockTurns") {
        return operation.turns.map((turn) => turn.from);
      }

      return operation.kind === "removeMockTurns" ? operation.froms : [];
    }),
  );

  const dated = new Set(kept.map((turn) => turn.from));

  const back = restored.settings.mocks.turns.filter(
    (turn) => touched.has(turn.from) && !dated.has(turn.from),
  );

  const turns = [...kept, ...back].toSorted((a, b) => a.from.localeCompare(b.from));

  return {
    ...restored,
    settings: { ...restored.settings, mocks: { ...restored.settings.mocks, turns } },
  };
}

export async function undoPathChange({
  change,
  context,
  onLessonStates,
}: {
  change: PlanChange;
  context: PlanContext;
  onLessonStates?: OnPathLessonStates;
}) {
  const snapshot = await loadPlanSnapshot(change.id);

  if (!snapshot || !(await canRestore(snapshot))) {
    return false;
  }

  const payload = parsePlanChangePayload(change.payload);
  const testedOut = change.kind === "testedOut";

  const items = testedOut
    ? await restoreTestedOutItems({ context, itemIds: payload.planItemIds, snapshot })
    : restorePathStatuses({ context, payload, snapshot });

  const [computed, skillIds] = await Promise.all([
    computePath({
      context: { ...context, items },
      state: testedOut
        ? context.state
        : keepLiveTurns({
            live: context.state,
            operations: payload.operations,
            restored: snapshot.state,
          }),
    }),
    testedOut && !payload.startedPastSkillIds
      ? loadPlanItemSkillIds({ goalId: context.goal.id, planItemIds: payload.planItemIds })
      : [],
  ]);

  const undoneTest: { context: TestEventContext | null } = { context: null };

  await commitPath({
    computed,
    context,
    extraWrites: async (tx) => {
      const undone = isPathProposal({ goalKind: context.goal.kind, operations: payload.operations })
        ? await toUndone({ change, tx })
        : { status: "undone" as const };

      const { count } = await tx.planChange.updateMany({
        data:
          undone.status === "undone"
            ? {
                ...undone,
                payload: toPlanChangePayload({ ...payload, undoneAt: new Date().toISOString() }),
              }
            : undone,
        where: { id: change.id, status: "applied" },
      });

      if (count === 0) {
        throw new PlanConflictError();
      }

      const first = computed.built.items.find(
        (item) => item.kind === "lesson" && item.status === "todo",
      );

      if (testedOut && first?.id && payload.planItemIds.includes(first.id)) {
        await replacePreparedSet(tx, {
          goalId: context.goal.id,
          now: new Date(),
          restoredKey: first.key,
        });
      }

      if (skillIds.length > 0) {
        await forgetAssumedSkills({ skillIds, tx, userId: context.goal.userId });
      }

      if (payload.testReceipt) {
        undoneTest.context = await undoTestOutResult({
          goal: context.goal,
          receipt: payload.testReceipt,
          tx,
        });
      } else if (payload.source === FOCUS_TEST_SOURCE) {
        undoneTest.context = testEventContext(context.goal, { questions: null, test: "focus" });
      }

      if (!testedOut && context.goal.kind === "exam" && readFocusTestRecord(context.goal)) {
        await keepTestFocus({
          areas:
            snapshot.testFocus === undefined
              ? await findOldTestFocus({ goalId: context.goal.id, tx })
              : snapshot.testFocus,
          goalId: context.goal.id,
          tx,
          userId: context.goal.userId,
        });
      }

      await oweGoalLessons({ db: tx, goalId: context.goal.id, userId: context.goal.userId });
    },
    onLessonStates,
  });

  if (undoneTest.context) {
    trackTestEvents(context.goal, [
      {
        name: "Test Result Undone",
        properties: {
          ...undoneTest.context,
          change_id: change.id,
          lessons_restored: payload.lessonsSkipped ?? 0,
        },
      },
    ]);
  }

  return true;
}
