import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { owePlanStartLessons } from "../follow-ups/owe-goal-lessons";
import { isPlanReady } from "./_utils/apply-plan-change";
import { listChangeTopics } from "./_utils/living-plan-change";
import { parsePlanChangePayload, toPlanChangePayload } from "./_utils/plan-change-payload";
import { loadPlanAtToken } from "./_utils/plan-token";
import { countLessons } from "./_utils/stand-in-lessons";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import { withPlanRetry } from "./plan-conflict";

export async function announceTestedOutItems({
  extraWrites,
  goalId,
  now,
  planItemIds,
  testedOutAt,
  timeZone,
}: {
  extraWrites?: (
    tx: TransactionClient,
    changeId: string | null,
    outcome: { lessonsSkipped: number; planVersion: number },
  ) => Promise<unknown>;
  goalId: string;
  now: Date;
  planItemIds: readonly string[];
  /** A resumed submission only announces item transitions it still owns. */
  testedOutAt?: Date;
  timeZone: string;
}): Promise<{ changeId: string | null; lessonsSkipped: number; planVersion: number } | null> {
  if (planItemIds.length === 0) {
    return null;
  }

  const requested = new Set(planItemIds);

  return withPlanRetry(async () => {
    const context = await loadPlanAtToken(goalId, { now, timeZone });

    if (!context || context.goal.status === "archived" || !isPlanReady(context)) {
      return null;
    }

    const announced = await prisma.orm.public.PlanChange.where({
      kind: "testedOut",
      planId: context.plan.id,
      status: "applied",
    })
      .select("payload")
      .all();

    const named = new Set(
      announced.flatMap((change) => parsePlanChangePayload(change.payload).planItemIds),
    );

    const items = context.items.filter(
      (item) =>
        requested.has(item.id) &&
        !named.has(item.id) &&
        item.status === "testedOut" &&
        (!testedOutAt || item.completedAt?.getTime() === testedOutAt.getTime()),
    );

    if (items.length === 0) {
      return null;
    }

    const skipped = new Set(items.map((item) => item.id));
    const lessonsSkipped = countLessons(items);

    const computed = await computePath({ context, now });

    const topics = listChangeTopics({
      graph: context.state.graph,
      skillIds: new Set(items.flatMap(({ skillId }) => skillId ?? [])),
    }).flatMap((area) => area.topics);

    const planVersion = context.plan.version + 1;

    const changeId = await commitPath({
      afterChange: (tx, id) =>
        extraWrites?.(tx, id, { lessonsSkipped, planVersion }) ?? Promise.resolve(),
      change: {
        kind: "testedOut",
        payload: toPlanChangePayload({
          lessonsSkipped,
          pathEffect: {
            ...computed.effect,
            topics: [...new Set([...computed.effect.topics, ...topics])],
          },
          planItemIds: [...skipped],
          source: "system",
        }),
        reason: "",
        status: "applied",
      },
      computed,
      context,
      extraWrites: (tx) => owePlanStartLessons({ db: tx, goalId, userId: context.goal.userId }),
    });

    return { changeId, lessonsSkipped, planVersion };
  });
}
