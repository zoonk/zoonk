import "server-only";
import { db, tables } from "@zoonk/db";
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

  await db.transaction(async (tx) => {
    await tx
      .insert(tables.brandPeople)
      .values({ ...organizationUser, consentedAt })
      .onConflictDoUpdate({
        set: { consentedAt },
        target: [tables.brandPeople.organizationId, tables.brandPeople.userId],
      });

    await sponsorHeldGoals(tx, userId);
  });

  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
}
