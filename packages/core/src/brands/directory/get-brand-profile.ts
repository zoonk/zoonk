import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { siteUrl } from "../sites/site-url";
import { findBrandSubscription } from "../sites/subscription";
import { offersLanguage } from "./_utils/offered-language";
import { getPageLine } from "./_utils/page-line";
import { readPageParts } from "./_utils/page-parts";
import { type BrandProfile } from "./contract";
import { getPublicBrandWhere } from "./list-brands";

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return db.query.organizations
    .findFirst({
      where: { AND: [getAddressWhere(brandSlug), getPublicBrandWhere(language)] },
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

  const [parts, subscription] = await Promise.all([
    readPageParts({ from: { company: isClaimed, zoonk: true }, language, organizationId: id }),
    isClaimed ? findBrandSubscription({ organizationId: id }) : null,
  ]);

  return {
    ...parts,
    color: brandSite?.color ?? brand.logoColor,
    domain,
    hasJobs: isClaimed && brandOpenings.length > 0,
    id,
    isClaimed,
    isVerified: domain !== null && subscription !== null,
    line: getPageLine({ page: brandPages[0], products: parts.products }),
    logo,
    name,
    slug,
    url: isClaimed ? siteUrl({ path: "/", slug }) : null,
  };
}
