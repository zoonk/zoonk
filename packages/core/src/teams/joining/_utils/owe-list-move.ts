import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";

/** The job that adds or undoes a list goes on by itself, whoever closes the page. */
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
