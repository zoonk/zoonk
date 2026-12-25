import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { findLiveSite } from "../sites/get-site";
import { requestSiteHost } from "../sites/request";

/** Someone who holds this unclaimed page's private link is looking at it in a browser. */
export async function recordFirstOpen(): Promise<void> {
  const request = await headers();
  const host = requestSiteHost(request);
  const site = host ? await findLiveSite(host, request) : null;

  if (!site || site.claimed) {
    return;
  }

  await db
    .update(tables.brandSites)
    .set({ firstOpenedAt: new Date() })
    .where(
      matching.brandSites({
        claimedAt: { isNull: true },
        firstOpenedAt: { isNull: true },
        organizationId: site.organizationId,
      }),
    );
}
