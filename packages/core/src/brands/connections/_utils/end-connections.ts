import { type TransactionClient } from "@zoonk/db";

/**
 * Ends what tools hold for one company, for one person or, without `userId`, for everyone: their next
 * request fails, and so does renewing.
 */
export async function endConnections(
  tx: TransactionClient,
  {
    clientId,
    organizationId,
    userId,
  }: { clientId?: string; organizationId: string; userId?: string },
): Promise<number> {
  const where = {
    referenceId: organizationId,
    ...(userId && { userId }),
    ...(clientId && { clientId }),
  };

  await tx.orm.public.OauthAccessToken.where(where).deleteAndCount();
  const count = await tx.orm.public.OauthRefreshToken.where(where).deleteAndCount();
  const consents = await tx.orm.public.OauthConsent.where(where).deleteAndCount();
  return count + consents;
}
