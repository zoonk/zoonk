import { and, countRows, found, listOf } from "@zoonk/db";
import { type GuestLinkContext } from "./merge-keyed-rows";

/**
 * Run before the guest's goals move. An account with no study goal takes the guest's onboarding
 * missions; one already on them unites both, keeping its own end; one on daily missions stays on
 * them. Done steps never come off. Core settles the merged missions once the guest's goals moved.
 */
export async function mergeOnboardingMissions({
  guestUserId,
  transaction,
  userId,
}: GuestLinkContext): Promise<void> {
  const [guest, account, studyGoals] = await Promise.all([
    transaction.orm.public.OnboardingMissions.where({ userId: guestUserId }).first(),
    transaction.orm.public.OnboardingMissions.where({ userId }).first(),
    countRows(
      transaction.orm.public.Goal.where((row) =>
        and(row.kind.neq("explain"), row.userId.eq(userId)),
      ),
    ),
  ]);

  if (!guest) {
    return;
  }

  if (account) {
    await found(
      transaction.orm.public.OnboardingMissions.where({ userId }).updateAll({
        done: [...new Set([...listOf(account.done), ...listOf(guest.done)])],
        skipped: [...new Set([...listOf(account.skipped), ...listOf(guest.skipped)])],
      }),
    );
  } else if (studyGoals === 0) {
    await transaction.orm.public.OnboardingMissions.create({
      createdAt: guest.createdAt,
      done: listOf(guest.done),
      resolvedAt: guest.resolvedAt,
      skipped: listOf(guest.skipped),
      userId,
    });
  }

  await found(transaction.orm.public.OnboardingMissions.where({ userId: guestUserId }).deleteAll());
}
