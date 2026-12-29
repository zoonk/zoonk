import "server-only";
import { db } from "@zoonk/db";
import { type PersonAddresses, toPersonAddresses } from "./person-addresses";

/** Where someone's page opens now. `isSubscriber`: from their own payments, not a company's. */
export async function findPersonAddresses({
  isSubscriber,
  userId,
  username,
}: {
  isSubscriber: boolean;
  userId: string;
  username: string;
}): Promise<PersonAddresses> {
  const domain = isSubscriber
    ? await db.query.siteDomains.findFirst({
        columns: { hostname: true },
        where: { userId, verifiedAt: { isNotNull: true } },
      })
    : null;

  return toPersonAddresses({ domain: domain?.hostname ?? null, isSubscriber, username });
}
