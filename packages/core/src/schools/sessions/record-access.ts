import "server-only";
import { getRequestIp } from "@zoonk/auth/request-ip";
import { db, tables } from "@zoonk/db";

/**
 * What the law asks us to keep of each session for six months: who, from where and when. It's written for
 * an account's sessions too, holds only these, and no screen reads it.
 */
export async function recordAccess({
  id,
  personId,
  request,
}: {
  id: string;
  personId: string;
  request: Headers;
}): Promise<void> {
  await db
    .insert(tables.accessRecords)
    .values({ createdAt: new Date(), id, ipAddress: getRequestIp(request), userId: personId });
}
