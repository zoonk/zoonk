import { type LiveCallConnection, type LiveCallEndReason, type TransactionClient } from "@zoonk/db";

/** Requires the learner's lock; returns whether this caller changed the connection to ended. */
export async function settleLiveCall({
  connection,
  costMicros,
  endReason,
  learnerSeconds,
  now,
  transaction,
}: {
  connection: LiveCallConnection;
  costMicros: number;
  endReason: LiveCallEndReason;
  learnerSeconds: number;
  now: Date;
  transaction: TransactionClient;
}): Promise<boolean> {
  if (connection.state === "ended") {
    return false;
  }

  const count = await transaction.orm.public.LiveCallConnection.where({
    id: connection.id,
    state: connection.state,
  }).updateAndCount({ costMicros, endReason, endedAt: now, state: "ended" });

  if (count === 0) {
    return false;
  }

  if (connection.userId) {
    await transaction.orm.public.UsageRecord.where({
      kind: "conversation",
      targetId: connection.id,
      userId: connection.userId,
    }).updateAndCount({ costMicros, seconds: learnerSeconds });
  }

  return true;
}
