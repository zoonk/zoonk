import "server-only";
import { db } from "@zoonk/db";
import { NOT_PRIVATE } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";

/** On a private link Admin opens for staff, so their look isn't taken for the company's. */
export const STAFF_VIEW_PARAM = "staff";

type Preview = { previewKey: string; slug: string };

/** The page a private link opens at this address, while nobody runs it. */
export function findPreviewedPage({ previewKey, slug }: Preview) {
  return db.query.brandSites
    .findFirst({
      columns: { state: true },
      where: {
        claimedAt: { isNull: true },
        organization: { slug },
        previewKey,
        removedAt: { isNull: true },
      },
    })
    .then((row) => row ?? null);
}

export async function checkBrandPreview(preview: Preview): Promise<boolean> {
  return (await findPreviewedPage(preview)) !== null;
}

/**
 * Where a private link leads once its page has another address: the same link there, or the page
 * itself after its company claimed it.
 */
export async function findPrivatePage(previewKey: string): Promise<string | null> {
  const site = await db.query.brandSites.findFirst({
    columns: { claimedAt: true },
    where: { ...NOT_PRIVATE, previewKey, removedAt: { isNull: true } },
    with: { organization: { columns: { slug: true } } },
  });

  return site
    ? siteUrl({ path: site.claimedAt ? "/" : `/open/${previewKey}`, slug: site.organization.slug })
    : null;
}
