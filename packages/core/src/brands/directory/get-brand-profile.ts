import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { isPrivateSite } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";
import { findBrandSubscription } from "../sites/subscription";
import { offersLanguage } from "./_utils/offered-language";
import { getPageLine } from "./_utils/page-line";
import { readPageParts } from "./_utils/page-parts";
import { type BrandProfile } from "./contract";

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return db.query.organizations
    .findFirst({
      where: { ...getAddressWhere(brandSlug), kind: "brand", slug: { ne: AI_ORG_SLUG } },
      with: {
        brandOpenings: { columns: { id: true }, limit: 1, where: { status: "open" } },
        brandPages: {
          columns: { line: true },
          where: { language, organization: offersLanguage(language) },
        },
        brandSite: true,
      },
    })
    .then((row) => row ?? null);
}

/**
 * A brand as anyone sees it. A page nobody claimed is private, so without courses of ours its brand
 * isn't found, and with them it shows nothing the company says of itself. A page taken down stays
 * down.
 */
export async function getBrandProfile({
  brandSlug,
  language,
}: {
  brandSlug: string;
  language: string;
}): Promise<BrandProfile | null> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, companyNameTag(brandSlug));

  const brand = await findBrand({ brandSlug, language });

  if (!brand) {
    return null;
  }

  const { brandOpenings, brandPages, brandSite, domain, id, logo, name, slug } = brand;
  cacheTag(siteTag(id));

  const isClaimed = Boolean(brandSite?.claimedAt);

  if (brandSite?.removedAt || (brandSite && isPrivateSite({ ...brandSite, claimed: isClaimed }))) {
    return null;
  }

  const [parts, subscription] = await Promise.all([
    readPageParts({ from: { company: isClaimed, zoonk: true }, language, organizationId: id }),
    isClaimed ? findBrandSubscription({ organizationId: id }) : null,
  ]);

  if (!isClaimed && parts.allCourses.length === 0) {
    return null;
  }

  return {
    ...parts,
    color: isClaimed ? (brandSite?.color ?? null) : null,
    domain,
    hasJobs: isClaimed && brandOpenings.length > 0,
    id,
    isClaimed,
    isVerified: domain !== null && subscription !== null,
    line: getPageLine({ page: brandPages[0], products: parts.products }),
    logo: isClaimed ? logo : null,
    name,
    slug,
    url: isClaimed ? siteUrl({ path: "/", slug }) : null,
  };
}
