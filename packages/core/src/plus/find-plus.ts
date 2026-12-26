import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../auth/subscription";
import { type ClaimSubject } from "../entitlements/_utils/find-sponsor";
import { findCovers } from "../teams/cover/find-covers";
import { pickCover } from "./pick-cover";

/** Who pays for somebody's Plus: they do, or the company they work for. */
export type Plus = { kind: "company"; organizationId: string } | { kind: "own" };

type Asked = { now: Date; subject?: ClaimSubject; userId: string };

/**
 * Whether somebody has Plus for `subject`, and whose it is: their own first, then the company that covers them.
 * Every place that decides access asks this, never for a subscription, which only says what they bought. Worked out
 * each time, so it ends the moment they leave. `userId` comes from a session or from a row's owner.
 */
export async function findPlus({
  db: database = db,
  now,
  subject,
  userId,
}: Asked & { db?: TransactionClient }): Promise<Plus | null> {
  const [own, covers] = await Promise.all([
    findActiveSubscriptionForUser({ client: database, now, userId }),
    findCovers(database, { now, userId }),
  ]);

  if (own) {
    return { kind: "own" };
  }

  const cover = await pickCover(database, { covers, subject, userId });
  return cover && { kind: "company", organizationId: cover.organizationId };
}
