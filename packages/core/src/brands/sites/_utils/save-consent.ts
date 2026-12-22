import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getFollowedBrandsCacheTag } from "../../../cache/tags";

/**
 * Saves that someone accepted what a company sees about them. Only a yes given to Zoonk counts, so
 * no request that came through a company's site may reach this.
 */
export async function saveConsent(organizationUser: {
  organizationId: string;
  userId: string;
}): Promise<void> {
  const consentedAt = new Date();

  await prisma.brandPerson.upsert({
    create: { ...organizationUser, consentedAt },
    update: { consentedAt },
    where: { organizationUser },
  });

  const { userId } = organizationUser;
  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
}
