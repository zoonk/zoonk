import "server-only";
import { type PlanChange } from "@zoonk/db";
import { type TestEventContext } from "../../analytics/test-event-catalog";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { forgetAssumedSkills, loadPlanItemSkillIds } from "../../learner/_utils/known-skills";
import { findOldTestFocus, keepTestFocus } from "../../learner/placement/_utils/focus-test-record";
import { FOCUS_TEST_SOURCE } from "../../learner/placement/focus-test-contract";
import { readFocusTestRecord } from "../../learner/placement/focus-test-state";
import { parsePlanChangePayload, toPlanChangePayload } from "../_utils/plan-change-payload";
import { type ContextPlanItem, type PlanContext } from "../_utils/plan-context";
import { type PlanSnapshot } from "../_utils/plan-snapshot";
import { canRestore, loadPlanSnapshot } from "../_utils/restore-plan";
import { undoTestOutResult } from "../_utils/undo-test-out-result";
import { toUndone } from "../_utils/undone-change-state";
import { PlanConflictError } from "../plan-conflict";
import { commitPath } from "./commit-path";
import { computePath } from "./compute-path";
import { type OnPathLessonStates } from "./open-lesson-states";
import { isPathProposal } from "./path-operations";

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

function restoreTestedOutItems({
  context,
  itemIds,
  snapshot,
}: {
  context: PlanContext;
  itemIds: readonly string[];
  snapshot: PlanSnapshot;
}): ContextPlanItem[] {
  const restored = new Map(context.items.map((item) => [item.id, item]));
  const prior = new Map(snapshot.items.map((item) => [item.id, item]));

  for (const id of itemIds) {
    const item = restored.get(id) ?? prior.get(id);

    if (item?.status === "testedOut") {
      restored.set(id, { ...item, completedAt: null, status: "todo" });
    }
  }

  return [...restored.values()];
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
    ? restoreTestedOutItems({ context, itemIds: payload.planItemIds, snapshot })
    : restorePathStatuses({ context, payload, snapshot });

  const [computed, skillIds] = await Promise.all([
    computePath({
      context: { ...context, items },
      state: testedOut ? context.state : snapshot.state,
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
      const undone = isPathProposal({
        goalKind: context.goal.kind,
        kind: change.kind,
        operations: payload.operations,
      })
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

      if (skillIds.length > 0) {
        await forgetAssumedSkills({ skillIds, tx, userId: context.goal.userId });
      }

      if (payload.testReceipt) {
        undoneTest.context = await undoTestOutResult({
          goal: context.goal,
          lessonsSkipped: payload.lessonsSkipped ?? 0,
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
