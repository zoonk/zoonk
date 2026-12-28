import { type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getActiveSubscriptionQuery } from "./active-subscription";

/**
 * Plus makes every certificate the learner earned one they can show, dated when they earned it,
 * and an issued one stays issued after Plus ends. Every write that can give Plus calls this in its
 * transaction, and every award does after writing rows, both under the learner's lock: whichever
 * commits second sees the other.
 *
 * `check` reads the subscription in `tx`. A verified grant, such as a Stripe event, issues even
 * when our copy reads ended, since a cancellation or refund may have ended it since; then it
 * covers only what was earned by `grantedAt`, so a grant delivered again after Plus ended doesn't
 * issue what was earned without it. Guests are never Plus.
 */
export async function issueEarnedCertificates(
  tx: TransactionClient,
  { now, plus, userId }: { now: Date; plus: "check" | { grantedAt: Date }; userId: string },
): Promise<number> {
  const user = await tx.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user || user.isAnonymous) {
    return 0;
  }

  await lockLearner(tx, { userId });

  const active = await tx.query.subscriptions.findFirst({
    columns: { id: true },
    ...getActiveSubscriptionQuery({ now, userId }),
  });

  if (plus === "check" && !active) {
    return 0;
  }

  const issued = await tx
    .update(tables.certificates)
    .set({ issuedAt: now })
    .where(
      matching.certificates({
        completedOn: { isNotNull: true },
        issuedAt: { isNull: true },
        userId,
        ...(plus !== "check" &&
          !active && {
            RAW: (row) => sql`coalesce(${row.completedAt}, ${row.createdAt}) <= ${plus.grantedAt}`,
          }),
      }),
    );

  return issued.rowCount ?? 0;
}
