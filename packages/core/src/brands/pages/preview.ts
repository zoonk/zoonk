import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { siteUrl } from "../sites/site-url";

/** On a private link Admin opens for staff, so their look isn't taken for the company's. */
export const STAFF_VIEW_PARAM = "staff";

export async function checkBrandPreview({
  slug,
  previewKey,
}: {
  slug: string;
  previewKey: string;
}) {
  return Boolean(
    await prisma.orm.public.BrandSite.where((row) =>
      and(
        row.claimedAt.isNull(),
        row.organization.some((organization) => organization.slug.eq(slug)),
        row.previewKey.eq(previewKey),
        row.removedAt.isNull(),
      ),
    )
      .select("id")
      .first(),
  );
}

/**
 * Where a private link leads once its page has another address: the same link there, or the page
 * itself after its company claimed it.
 */
export async function findPrivatePage(previewKey: string): Promise<string | null> {
  const site = await prisma.orm.public.BrandSite.where({ previewKey, removedAt: null })
    .select("claimedAt")
    .include("organization", (organization) => organization.select("slug"))
    .first();

  return (
    site &&
    siteUrl({
      path: site.claimedAt ? "/" : `/open/${previewKey}`,
      slug: related(site.organization).slug,
    })
  );
}
