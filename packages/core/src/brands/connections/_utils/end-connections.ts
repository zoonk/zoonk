import { type TransactionClient } from "@zoonk/db";

/** Ends what a person's tools hold for one company: their next request fails, and so does renewing. */
export async function endConnections(
  tx: TransactionClient,
  {
    clientId,
    organizationId,
    userId,
  }: { clientId?: string; organizationId: string; userId: string },
): Promise<number> {
  const where = { referenceId: organizationId, userId, ...(clientId && { clientId }) };
  await tx.oauthAccessToken.deleteMany({ where });
  const { count } = await tx.oauthRefreshToken.deleteMany({ where });
  const consents = await tx.oauthConsent.deleteMany({ where });
  return count + consents.count;
}
