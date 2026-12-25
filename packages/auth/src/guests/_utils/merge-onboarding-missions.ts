import { eq, foundRow, matching, tables } from "@zoonk/db";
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
    transaction.query.onboardingMissions.findFirst({ where: { userId: guestUserId } }),
    transaction.query.onboardingMissions.findFirst({ where: { userId } }),
    transaction.$count(tables.goals, matching.goals({ kind: { ne: "explain" }, userId })),
  ]);

  if (!guest) {
    return;
  }

  if (account) {
    foundRow(
      await transaction
        .update(tables.onboardingMissions)
        .set({
          done: [...new Set([...account.done, ...guest.done])],
          skipped: [...new Set([...account.skipped, ...guest.skipped])],
        })
        .where(eq(tables.onboardingMissions.userId, userId))
        .returning({ userId: tables.onboardingMissions.userId }),
    );
  } else if (studyGoals === 0) {
    await transaction
      .insert(tables.onboardingMissions)
      .values({
        createdAt: guest.createdAt,
        done: guest.done,
        resolvedAt: guest.resolvedAt,
        skipped: guest.skipped,
        userId,
      });
  }

  foundRow(
    await transaction
      .delete(tables.onboardingMissions)
      .where(eq(tables.onboardingMissions.userId, guestUserId))
      .returning({ userId: tables.onboardingMissions.userId }),
  );
}
