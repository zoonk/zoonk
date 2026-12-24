import { type TransactionClient } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { activeSubscriptions } from "./active-subscription";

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
  const user = await tx.orm.public.User.where({ id: userId }).select("isAnonymous").first();

  if (!user || user.isAnonymous) {
    return 0;
  }

  await lockLearner(tx, { userId });

  const active = await activeSubscriptions(tx, { now, userId }).select("id").first();

  if (plus === "check" && !active) {
    return 0;
  }

  const earned = tx.orm.public.Certificate.where({ issuedAt: null, userId });

  const covered =
    plus !== "check" && !active ? earned.where((row) => row.createdAt.lte(plus.grantedAt)) : earned;

  return covered.updateAndCount({ issuedAt: now });
}
