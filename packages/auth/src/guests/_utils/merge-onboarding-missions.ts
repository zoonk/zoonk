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
    transaction.onboardingMissions.findUnique({ where: { userId: guestUserId } }),
    transaction.onboardingMissions.findUnique({ where: { userId } }),
    transaction.goal.count({ where: { kind: { not: "explain" }, userId } }),
  ]);

  if (!guest) {
    return;
  }

  if (account) {
    await transaction.onboardingMissions.update({
      data: {
        done: [...new Set([...account.done, ...guest.done])],
        skipped: [...new Set([...account.skipped, ...guest.skipped])],
      },
      where: { userId },
    });
  } else if (studyGoals === 0) {
    await transaction.onboardingMissions.create({
      data: {
        createdAt: guest.createdAt,
        done: guest.done,
        resolvedAt: guest.resolvedAt,
        skipped: guest.skipped,
        userId,
      },
    });
  }

  await transaction.onboardingMissions.delete({ where: { userId: guestUserId } });
}
