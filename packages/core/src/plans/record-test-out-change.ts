import "server-only";
import { type TransactionClient, and, found } from "@zoonk/db";
import { owePlanStartLessons } from "../follow-ups/owe-goal-lessons";
import { listChangeTopics } from "./_utils/living-plan-change";
import { toPlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanContext } from "./_utils/plan-context";
import { savePlanSnapshot } from "./_utils/plan-snapshot";
import { countLessons } from "./_utils/stand-in-lessons";
import { exemptKnownClosers } from "./path/known-closers";

type Input = {
  goalId: string;
  itemIds: readonly string[];
  now: Date;
  receipt: string;
  lineSkillIds?: readonly string[];
  startedPastSkillIds?: readonly string[];
  timeZone: string;
  tx: TransactionClient;
  userId: string;
};

/** Call under the learner and plan locks, in the same write that tested out the items. */
export async function recordTestOutChange(input: Input): Promise<void> {
  const { goalId, itemIds, now, receipt, timeZone, tx, userId } = input;

  const starts = input.startedPastSkillIds;

  if (itemIds.length === 0 && !starts?.length) {
    return;
  }

  const goals = await tx.orm.public.Goal.where({ userId })
    .where((goal) =>
      starts?.length
        ? goal.id.eq(goalId)
        : goal.plan.some((plan) =>
            plan.items.some((item) => and(item.id.in([...itemIds]), item.status.eq("testedOut"))),
          ),
    )
    .all();

  const skipped = new Set(itemIds);

  await Promise.all(
    goals.map(async (goal) => {
      const context = await loadPlanContext({
        db: tx,
        goal,
        now,
        timeZone: goal.id === goalId ? timeZone : null,
      });

      if (!context) {
        return;
      }

      const items = context.items.filter(
        ({ id, status }) => skipped.has(id) && status === "testedOut",
      );

      const versionAfter = context.plan.version + 1;

      const lessonsSkipped = countLessons(
        starts ? items.filter((item) => item.kind === "lesson") : items,
      );

      const topicsLeftOut = listChangeTopics({
        graph: context.state.graph,
        skillIds: new Set(starts ?? items.flatMap(({ skillId }) => skillId ?? [])),
      });

      await found(
        tx.orm.public.Plan.where({ id: context.plan.id })
          .select("id")
          .updateAll({ version: versionAfter }),
      );

      await tx.orm.public.PlanChangeSnapshot.where((row) =>
        row.change.some((entry) => entry.planId.eq(context.plan.id)),
      ).deleteAndCount();

      const change = await tx.orm.public.PlanChange.select("id").create({
        createdAt: now,
        kind: "testedOut",
        payload: toPlanChangePayload({
          lessonsSkipped,
          pathEffect: {
            lessonsAdded: 0,
            lessonsRemoved: 0,
            topics: [...new Set(topicsLeftOut.flatMap(({ topics }) => topics))],
          },
          planItemIds: items.map(({ id }) => id),
          testReceipt: receipt,
          ...(input.lineSkillIds && { lineSkillIds: [...input.lineSkillIds] }),
          ...(starts && { startedPastSkillIds: [...starts] }),
          versionAfter,
        }),
        planId: context.plan.id,
        reason: starts
          ? "Your placement test found your starting lesson."
          : "Placement or a test-out skipped lessons the learner already knows.",
        status: "applied",
      });

      await savePlanSnapshot({ changeId: change.id, context, tx });

      await exemptKnownClosers(tx, { goalId: goal.id });

      await owePlanStartLessons({ db: tx, goalId: goal.id, userId });
    }),
  );
}
