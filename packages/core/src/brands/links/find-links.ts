import "server-only";
import { type Filter, db } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { readPageTags } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import { fetchDocument } from "../../library/sources/fetch-document";
import { getPublicBrandWhere } from "../directory/list-brands";
import { sitePageTags } from "../sites/get-site";
import { saveFoundLinks } from "./save-found-links";
import { findSiteAccounts } from "./site-accounts";

const PAGE_BYTES = 2_000_000;
const DEADLINE_MS = 10_000;
const BRANDS_PER_SWEEP = 25;

/** Its accounts were never looked for, or left with the team that chose them. */
const OWED = {
  domain: { isNotNull: true },
  links: { isNull: true },
} satisfies Filter<"organizations">;

/**
 * Internal workflow bridge for the daily sweep: brands anyone can open, or that a company is getting
 * ready.
 */
export async function listBrandsOwedLinks(): Promise<string[]> {
  const isRun = {
    brandSite: {
      claimedAt: { isNotNull: true },
      removedAt: { isNull: true },
      state: { in: ["draft", "ready"] },
    },
  } satisfies Filter<"organizations">;

  const brands = await db.query.organizations.findMany({
    columns: { id: true },
    limit: BRANDS_PER_SWEEP,
    orderBy: { id: "asc" },
    where: { AND: [OWED, { OR: [isRun, getPublicBrandWhere()] }] },
  });

  return brands.map(({ id }) => id);
}

/** Internal workflow bridge. Throws when the website doesn't answer. */
export async function findBrandLinks(organizationId: string): Promise<void> {
  const brand = await db.query.organizations.findFirst({
    columns: { domain: true, website: true },
    where: { ...OWED, id: organizationId },
  });

  if (!brand?.domain) {
    return;
  }

  const home = await fetchDocument(brand.website ?? `https://${brand.domain}/`, {
    deadlineMs: DEADLINE_MS,
    maxBytes: PAGE_BYTES,
  });

  // A website that sends its visitors elsewhere shows someone else's accounts.
  const isOwn = home.contentType.includes("html") && toRegistrableDomain(home.url) === brand.domain;

  const links = isOwn
    ? findSiteAccounts({
        domain: brand.domain,
        tags: readPageTags({
          html: decodePage({ bytes: home.bytes, charset: home.charset, isHtml: true }),
          url: home.url,
        }),
      })
    : [];

  await saveFoundLinks(db, { links, organizationId });
  revalidateCourseContent(sitePageTags(organizationId));
}

/** Internal workflow bridge, after its website never answered: nobody waits for it every day. */
export async function giveUpOnLinks(organizationId: string): Promise<void> {
  await saveFoundLinks(db, { links: [], organizationId });
}
