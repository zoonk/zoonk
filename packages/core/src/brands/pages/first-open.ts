import "server-only";
import { prisma } from "@zoonk/db";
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

  await prisma.orm.public.BrandSite.where({
    claimedAt: null,
    firstOpenedAt: null,
    organizationId: site.organizationId,
  }).updateAndCount({ firstOpenedAt: new Date() });
}
