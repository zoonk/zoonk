import "server-only";
import { type LearningEvent, type TransactionClient, and, jsonAt, prisma } from "@zoonk/db";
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
      ? await tx.orm.public.Plan.where((row) =>
          row.items.some((entry) => entry.id.in(sharedItemIds)),
        )
          .select("goalId")
          .include("goal", (rows) => rows.select("timezone"))
          .include("items", (rows) => rows.where((row) => row.id.in(sharedItemIds)).select("id"))
          .all()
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
    const count = await tx.orm.public.LearningEvent.where((row, tools) =>
      and(jsonAt(tools, row.contentIds, ["pendingPlans"]).eq(plans), row.id.eq(event.id)),
    ).updateAndCount({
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
    });

    if (count === 0) {
      throw settled;
    }
  };

  const { error } = await safeAsync(async () => {
    if (plan.itemIds.length === 0) {
      await refreshGoalPath({ goalId: plan.goalId });
      await save(prisma, null);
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
      await save(prisma, null);
    }
  });

  if (error && error !== settled) {
    throw error;
  }

  return finishTestOutPlans(
    await prisma.orm.public.LearningEvent.where({ id: event.id }).firstOrThrow(),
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
