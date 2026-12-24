import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { readCovers } from "../learner/facts/plus";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getLearnerSession } from "../users/get-session";

/** The name of the company that pays for anything this person learns alone, to say so to them and nobody else. */
export async function getCoveringCompany(): Promise<string | null> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session || session.user.isAnonymous || session.site) {
    return null;
  }

  const userId = session.user.id;
  cacheTag(getUserSubscriptionCacheTag(userId));

  const [own, covers] = await Promise.all([readActiveSubscription(userId), readCovers(userId)]);
  const cover = covers.find(({ languages }) => languages === null);

  if (own || !cover) {
    return null;
  }

  const company = await prisma.organization.findUnique({
    select: { name: true },
    where: { id: cover.organizationId },
  });

  return company?.name ?? null;
}
