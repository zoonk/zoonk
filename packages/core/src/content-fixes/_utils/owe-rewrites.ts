import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";

/** One run writes everything a batch approved, however many of its changes ask for it. */
export async function oweRewrites(tx: TransactionClient, fixId: string): Promise<void> {
  const { batchId, deciderId } = await tx.contentFix.findUniqueOrThrow({
    select: { batchId: true, deciderId: true },
    where: { id: fixId },
  });

  if (!deciderId) {
    throw new Error("An applied fix owes its rewrites to the person who approved it.");
  }

  await oweFollowUps({
    db: tx,
    followUps: [{ input: { batchId }, kind: "rewriteLessons" }],
    userId: deciderId,
  });
}
