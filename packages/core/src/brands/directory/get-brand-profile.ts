import "server-only";
import { getAddressWhere, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { isPrivateSite } from "../sites/private-site";
import { siteUrl } from "../sites/site-url";
import { getPageLine } from "./_utils/page-line";
import { type BrandProfile } from "./contract";
import { getProductCourseWhere } from "./list-brands";

const MAX_COURSES = 24;

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return prisma.organization.findFirst({
    include: {
      brandPages: { where: { language } },
      brandProblems: {
        orderBy: { starterPosition: "asc" },
        select: { id: true, title: true },
        where: { answerable: true, language, starterPosition: { not: null } },
      },
      brandSite: true,
      courses: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, slug: true, title: true },
        take: MAX_COURSES,
        where: getProductCourseWhere(language),
      },
      products: {
        orderBy: { id: "asc" },
        select: { id: true, name: true },
        where: { archivedAt: null },
      },
    },
    where: { ...getAddressWhere(brandSlug), kind: "brand", slug: { not: AI_ORG_SLUG } },
  });
}

/**
 * A brand as anyone sees it. A page nobody claimed is private, so without courses of ours its brand
 * isn't found, and with them nothing of that page shows. A page taken down stays down.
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

  cacheTag(siteTag(brand.id));

  const { brandSite, courses, id, name, products, slug } = brand;

  if (brandSite?.removedAt) {
    return null;
  }

  if (
    brandSite &&
    isPrivateSite({ claimed: Boolean(brandSite.claimedAt), state: brandSite.state })
  ) {
    return null;
  }

  const shared = { courses, id, name, products, slug };

  if (brandSite?.claimedAt && brandSite.state === "ready") {
    const [page] = brand.brandPages;

    return {
      ...shared,
      color: brandSite.color,
      domain: brand.domain,
      example: page?.example ?? null,
      kind: "company",
      line: getPageLine(page, products),
      logo: brand.logo,
      problems: brand.brandProblems,
      question: page?.question ?? null,
      url: siteUrl({ path: "/", slug }),
    };
  }

  return courses.length > 0
    ? {
        ...shared,
        color: null,
        domain: null,
        example: null,
        kind: "zoonk",
        line: null,
        logo: null,
        problems: [],
        question: null,
        url: null,
      }
    : null;
}
