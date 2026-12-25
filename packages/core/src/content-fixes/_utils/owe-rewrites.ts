import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findFixApprover } from "./fix-approver";

/** One run writes everything a batch approved, however many of its changes ask for it. */
export async function oweRewrites(tx: TransactionClient, fixId: string): Promise<void> {
  const { batchId, userId } = await findFixApprover(tx, fixId);

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { batchId }, kind: "rewriteLessons" }],
    userId,
  });
}
