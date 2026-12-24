import { type TransactionClient, queryRows, sql } from "@zoonk/db";
import { getActivityDay } from "../learner/_utils/activity-day";
import { projectPersistedEnergy } from "../progress/energy";

/**
 * Call before other learner-row locks: owner then progress matches guest linking; capture completion
 * time only after locking. `finishedAt` credits a hand-in settled later at the moment it happened.
 */
export async function getCompletionEnergyContext({
  finishedAt,
  timeZone,
  transaction,
  userId,
}: {
  finishedAt?: Date;
  timeZone: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<{
  completedAt: Date;
  completionDate: Date;
  currentEnergy: number;
  lastActiveAt: Date | null;
}> {
  await queryRows(
    sql`
    SELECT "id"
    FROM "users"
    WHERE "id" = ${userId}::uuid
    FOR KEY SHARE
  `,
    {},
    transaction,
  );

  await transaction.orm.public.UserProgress.createAndCount([{ userId }], { onConflict: "skip" });

  await queryRows(
    sql`
    SELECT "id"
    FROM "user_progress"
    WHERE "user_id" = ${userId}::uuid
    FOR UPDATE
  `,
    {},
    transaction,
  );

  const completedAt = finishedAt ?? new Date();
  const completionDate = getActivityDay({ finishedAt: completedAt, goal: null, timeZone });
  const progress = await transaction.orm.public.UserProgress.where({ userId }).firstOrThrow();

  const projection = projectPersistedEnergy({
    persistedEnergy: progress,
    targetDate: completionDate,
    timeZone,
  });

  return {
    completedAt,
    completionDate,
    currentEnergy: projection.currentEnergy,
    lastActiveAt: progress.lastActiveAt,
  };
}
