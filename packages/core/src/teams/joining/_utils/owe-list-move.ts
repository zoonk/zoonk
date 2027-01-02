import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";

export function oweListMove(
  tx: TransactionClient,
  { listId, organizationId, userId }: { listId: string; organizationId: string; userId: string },
): Promise<void> {
  return oweFollowUps({
    db: tx,
    followUps: [{ input: { job: "movePeople", listId, organizationId }, kind: "teams" }],
    userId,
  });
}
