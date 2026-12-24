import "server-only";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { readPreviewKey } from "../sites/request";
import { siteUrl } from "../sites/site-url";

export async function checkBrandPreview({
  slug,
  previewKey,
}: {
  slug: string;
  previewKey: string;
}) {
  return Boolean(
    await prisma.brandSite.findUnique({
      select: { id: true },
      where: { claimedAt: null, organization: { slug }, previewKey, removedAt: null },
    }),
  );
}

/**
 * Where a private link leads once its page has another address: the same link there, or the page
 * itself after its company claimed it.
 */
export async function findPrivatePage(previewKey: string): Promise<string | null> {
  const site = await prisma.brandSite.findUnique({
    select: { claimedAt: true, organization: { select: { slug: true } } },
    where: { previewKey, removedAt: null },
  });

  return (
    site &&
    siteUrl({ path: site.claimedAt ? "/" : `/open/${previewKey}`, slug: site.organization.slug })
  );
}

/** Where this browser's private link leads when the page isn't at the address it opened, or null. */
export async function findMovedPrivatePage(): Promise<string | null> {
  const key = readPreviewKey(await headers());
  return key ? findPrivatePage(key) : null;
}
