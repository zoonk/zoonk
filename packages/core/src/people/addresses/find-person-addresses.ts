import "server-only";
import { db } from "@zoonk/db";
import { type PageAddress } from "../public/contract";
import { getPersonSiteAddress } from "./person-addresses";

/** A subscriber's own address: their domain once it opens their page, and `name.zoonk.me` before. */
export async function findSiteAddress({
  userId,
  username,
}: {
  userId: string;
  username: string;
}): Promise<PageAddress | null> {
  const domain = await db.query.siteDomains.findFirst({
    columns: { hostname: true },
    where: { userId, verifiedAt: { isNotNull: true } },
  });

  return domain
    ? { label: domain.hostname, url: `https://${domain.hostname}` }
    : getPersonSiteAddress(username);
}
