import {
  type LiveCallConnection,
  type LiveCallEndReason,
  type TransactionClient,
  matching,
  tables,
} from "@zoonk/db";
import { settleHoldInWrite } from "../../brands/billing/charges";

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

  const count =
    (
      await transaction
        .update(tables.liveCallConnections)
        .set({ costMicros, endReason, endedAt: now, state: "ended" })
        .where(matching.liveCallConnections({ id: connection.id, state: connection.state }))
    ).rowCount ?? 0;

  if (count === 0) {
    return false;
  }

  // Its cost is charged right after, in the same write, and still counts. A practice's hold goes on
  // until the practice ends, however many calls it took.
  if (connection.holdId && connection.purpose === "conversation") {
    await settleHoldInWrite(transaction, connection.holdId);
  }

  if (connection.userId) {
    await transaction
      .update(tables.usageRecords)
      .set({ costMicros, seconds: learnerSeconds })
      .where(
        matching.usageRecords({
          kind: "conversation",
          targetId: connection.id,
          userId: connection.userId,
        }),
      );
  }

  return true;
}
