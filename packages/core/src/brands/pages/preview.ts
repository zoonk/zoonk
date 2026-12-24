import "server-only";
import { prisma } from "@zoonk/db";
import { NOT_PRIVATE } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";

/** On a private link Admin opens for staff, so their look isn't taken for the company's. */
export const STAFF_VIEW_PARAM = "staff";

type Preview = { previewKey: string; slug: string };

/** The page a private link opens at this address, while nobody runs it. */
export function findPreviewedPage({ previewKey, slug }: Preview) {
  return prisma.brandSite.findUnique({
    select: { state: true },
    where: { claimedAt: null, organization: { slug }, previewKey, removedAt: null },
  });
}

export async function checkBrandPreview(preview: Preview): Promise<boolean> {
  return (await findPreviewedPage(preview)) !== null;
}

/**
 * Where a private link leads once its page has another address: the same link there, or the page
 * itself after its company claimed it.
 */
export async function findPrivatePage(previewKey: string): Promise<string | null> {
  const site = await prisma.brandSite.findUnique({
    select: { claimedAt: true, organization: { select: { slug: true } } },
    where: { ...NOT_PRIVATE, previewKey, removedAt: null },
  });

  return (
    site &&
    siteUrl({ path: site.claimedAt ? "/" : `/open/${previewKey}`, slug: site.organization.slug })
  );
}
