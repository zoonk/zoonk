import "server-only";
import { type PlanChange } from "@zoonk/db";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { forgetAssumedSkills, loadPlanItemSkillIds } from "../../learner/_utils/known-skills";
import { parsePlanChangePayload, toPlanChangePayload } from "../_utils/plan-change-payload";
import { type ContextPlanItem, type PlanContext } from "../_utils/plan-context";
import { type PlanSnapshot } from "../_utils/plan-snapshot";
import { canRestore, loadPlanSnapshot } from "../_utils/restore-plan";
import { PlanConflictError } from "../plan-conflict";
import { commitPath } from "./commit-path";
import { computePath } from "./compute-path";

function restorePathStatuses({
  context,
  payload,
  snapshot,
}: {
  context: PlanContext;
  payload: ReturnType<typeof parsePlanChangePayload>;
  snapshot: PlanSnapshot;
}): ContextPlanItem[] {
  const restored = new Map(snapshot.items.map((item) => [item.id, item]));
  const learned = new Set(payload.planItemIds);

  context.items.forEach((item) => {
    if (item.status === "done" || !restored.has(item.id)) {
      restored.set(item.id, item);
    }
  });

  return [...restored.values()].map((item) =>
    item.status === "testedOut" && learned.has(item.id)
      ? { ...item, completedAt: null, status: "todo" }
      : item,
  );
}

export async function undoPathChange({
  change,
  context,
}: {
  change: PlanChange;
  context: PlanContext;
}) {
  const snapshot = await loadPlanSnapshot(change.id);

  if (!snapshot || !(await canRestore(snapshot))) {
    return false;
  }

  const payload = parsePlanChangePayload(change.payload);

  const [computed, skillIds] = await Promise.all([
    computePath({
      context: { ...context, items: restorePathStatuses({ context, payload, snapshot }) },
      state: {
        ...snapshot.state,
        goal: { ...snapshot.state.goal, dailyMinutes: context.goal.dailyMinutes },
      },
    }),
    change.kind === "testedOut" && !payload.startedPastSkillIds
      ? loadPlanItemSkillIds({ goalId: context.goal.id, planItemIds: payload.planItemIds })
      : [],
  ]);

  await commitPath({
    computed,
    context,
    extraWrites: async (tx) => {
      const { count } = await tx.planChange.updateMany({
        data: {
          payload: toPlanChangePayload({ ...payload, undoneAt: new Date().toISOString() }),
          status: "undone",
        },
        where: { id: change.id, status: "applied" },
      });

      if (count === 0) {
        throw new PlanConflictError();
      }

      if (skillIds.length > 0) {
        await forgetAssumedSkills({ skillIds, tx, userId: context.goal.userId });
      }

      await oweGoalLessons({ db: tx, goalId: context.goal.id, userId: context.goal.userId });
    },
  });

  return true;
}
