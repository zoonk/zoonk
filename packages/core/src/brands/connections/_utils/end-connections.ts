import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";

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
  } satisfies Filter<"oauthAccessTokens">;

  await tx.delete(tables.oauthAccessTokens).where(matching.oauthAccessTokens(where));

  const count =
    (await tx.delete(tables.oauthRefreshTokens).where(matching.oauthRefreshTokens(where)))
      .rowCount ?? 0;

  const consents = await tx.delete(tables.oauthConsents).where(matching.oauthConsents(where));
  return count + (consents.rowCount ?? 0);
}
