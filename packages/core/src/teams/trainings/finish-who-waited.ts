import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";

/** A course stopped asking for something, so whoever waited only for that is done, in a moment. */
export async function finishWhoWaited(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  await oweFollowUps({
    db: tx,
    followUps: [{ input: { job: "finishWaiting", organizationId }, kind: "teams" }],
    userId,
  });
}
