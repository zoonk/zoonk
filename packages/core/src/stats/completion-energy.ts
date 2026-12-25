import { type TransactionClient, foundRow, sql, tables } from "@zoonk/db";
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
  await transaction.execute(sql`
    SELECT "id"
    FROM "users"
    WHERE "id" = ${userId}::uuid
    FOR KEY SHARE
  `);

  await transaction.insert(tables.userProgress).values([{ userId }]).onConflictDoNothing();

  await transaction.execute(sql`
    SELECT "id"
    FROM "user_progress"
    WHERE "user_id" = ${userId}::uuid
    FOR UPDATE
  `);

  const completedAt = finishedAt ?? new Date();
  const completionDate = getActivityDay({ finishedAt: completedAt, goal: null, timeZone });
  const progress = foundRow(await transaction.query.userProgress.findFirst({ where: { userId } }));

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
