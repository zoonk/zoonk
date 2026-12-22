import "server-only";
import { prisma } from "@zoonk/db";
import { getLearnerSession } from "../../users/get-session";

/** Whether the person on a company's site follows it; null without an account, which following needs. */
export async function getSiteFollowing(): Promise<boolean | null> {
  const learner = await getLearnerSession();

  if (!learner?.site || learner.user.isAnonymous) {
    return null;
  }

  const person = await prisma.brandPerson.findUnique({
    select: { followedAt: true },
    where: {
      organizationUser: { organizationId: learner.site.organizationId, userId: learner.user.id },
    },
  });

  return Boolean(person?.followedAt);
}

/**
 * Follows the company whose site the person is on, or stops. Someone signed in on a subscribed
 * company's site already accepted that it sees their name and email, so nothing is asked here.
 */
export async function setSiteFollowing(
  follows: boolean,
): Promise<{ status: "saved" | "unauthorized" }> {
  const learner = await getLearnerSession();

  if (!learner?.site || learner.user.isAnonymous) {
    return { status: "unauthorized" };
  }

  const organizationUser = { organizationId: learner.site.organizationId, userId: learner.user.id };

  const followedAt = follows ? new Date() : null;

  await prisma.brandPerson.upsert({
    create: { ...organizationUser, followedAt },
    update: { followedAt },
    where: { organizationUser },
  });

  return { status: "saved" };
}
