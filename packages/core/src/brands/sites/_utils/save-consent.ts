import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getFollowedBrandsCacheTag } from "../../../cache/tags";
import { sponsorHeldGoals } from "../../../entitlements/sponsor-held-goals";

/**
 * Saves that someone accepted what a company sees about them. Only a yes given to Zoonk counts, so
 * no request that came through a company's site may reach this.
 */
export async function saveConsent(organizationUser: {
  organizationId: string;
  userId: string;
}): Promise<void> {
  const consentedAt = new Date();
  const { userId } = organizationUser;

  await prisma.transaction(async (tx) => {
    await tx.orm.public.BrandPerson.upsert({
      conflictOn: ["organizationId", "userId"],
      create: { ...organizationUser, consentedAt },
      update: { consentedAt },
    });

    await sponsorHeldGoals(tx, userId);
  });

  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
}
