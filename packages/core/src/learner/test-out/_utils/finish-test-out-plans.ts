import "server-only";
import {
  type LearningEvent,
  type TransactionClient,
  db,
  foundRow,
  jsonAt,
  matching,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { announceTestedOutItems } from "../../../plans/announce-tested-out-items";
import { refreshGoalPath } from "../../../plans/refresh-goal-path";
import { getAnswerTimeZone } from "../../_utils/owned-goal";
import { findTestOutEvent } from "./test-out-receipt";

const pendingPlan = z.object({
  goalId: z.string(),
  itemIds: z.array(z.string()),
  timeZone: z.string(),
});

const pendingPlansSchema = z.tuple([pendingPlan], pendingPlan);

export async function pendingTestOutPlans({
  goalId,
  itemIds,
  sharedItemIds,
  timeZone,
  tx,
}: {
  goalId: string;
  itemIds: string[];
  sharedItemIds: string[];
  timeZone: string;
  tx: TransactionClient;
}) {
  const shared =
    sharedItemIds.length > 0
      ? await tx.query.plans.findMany({
          columns: { goalId: true },
          where: { items: { id: { in: [...sharedItemIds] } } },
          with: {
            goal: { columns: { timezone: true } },
            items: { columns: { id: true }, where: { id: { in: [...sharedItemIds] } } },
          },
        })
      : [];

  return [
    ...shared.map((plan) => ({
      goalId: plan.goalId,
      itemIds: plan.items.map(({ id }) => id),
      timeZone: getAnswerTimeZone({ goal: plan.goal }),
    })),
    { goalId, itemIds, timeZone },
  ];
}

/** Each plan commit removes its own pending work. A retry resumes with the first unfinished goal. */
export async function finishTestOutPlans(event: LearningEvent): Promise<LearningEvent> {
  if (!isJsonObject(event.contentIds) || !event.contentIds.pendingPlans) {
    return event;
  }

  const { pendingPlans, ...content } = event.contentIds;
  const plans = pendingPlansSchema.parse(pendingPlans);
  const [plan, ...remaining] = plans;

  const settled = new Error("The test-out plan was already settled");

  const save = async (
    tx: TransactionClient,
    changeId: string | null,
    outcome?: { lessonsSkipped: number; planVersion: number },
  ) => {
    const { rowCount } = await tx
      .update(tables.learningEvents)
      .set({
        contentIds: {
          ...content,
          ...(remaining.length > 0 && { pendingPlans: remaining }),
          ...(plan.goalId === event.goalId &&
            outcome && {
              ...(changeId && { planChangeId: changeId }),
              lessonsSkipped: String(outcome.lessonsSkipped),
              planVersion: String(outcome.planVersion),
            }),
        },
      })
      .where(
        matching.learningEvents({
          RAW: (row) => jsonAt(row.contentIds, ["pendingPlans"]).eq(plans),
          id: event.id,
        }),
      );

    const count = rowCount ?? 0;

    if (count === 0) {
      throw settled;
    }
  };

  const { error } = await safeAsync(async () => {
    if (plan.itemIds.length === 0) {
      await refreshGoalPath({ goalId: plan.goalId });
      await save(db, null);
      return;
    }

    const announced = await announceTestedOutItems({
      extraWrites: save,
      goalId: plan.goalId,
      now: new Date(),
      planItemIds: plan.itemIds,
      testedOutAt: event.endedAt ?? event.createdAt,
      timeZone: plan.timeZone,
    });

    if (!announced) {
      await save(db, null);
    }
  });

  if (error && error !== settled) {
    throw error;
  }

  return finishTestOutPlans(
    foundRow(await db.query.learningEvents.findFirst({ where: { id: event.id } })),
  );
}

/** Internal: settle the result for a sitting recorded by the learner's finish. */
export async function settleTestOutPlans(input: {
  goalId: string;
  testOutId: string;
  userId: string;
}): Promise<void> {
  const event = await findTestOutEvent(input);

  if (event) {
    await finishTestOutPlans(event);
  }
}
