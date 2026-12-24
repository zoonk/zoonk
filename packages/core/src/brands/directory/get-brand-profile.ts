import "server-only";
import { and, getAddressWhere, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG, companyNameTag, siteTag } from "../../cache/tags";
import { siteUrl } from "../sites/site-url";
import { getPageLine } from "./_utils/page-line";
import { type BrandProfile } from "./contract";
import { getProductCourseWhere } from "./list-brands";

const MAX_COURSES = 24;

function findBrand({ brandSlug, language }: { brandSlug: string; language: string }) {
  return prisma.orm.public.Organization.where(getAddressWhere(brandSlug))
    .where((row) => and(row.kind.eq("brand"), row.slug.neq(AI_ORG_SLUG)))
    .include("brandPages", (brandPages) => brandPages.where({ language }))
    .include("brandProblems", (brandProblems) =>
      brandProblems
        .where((brandProblem) =>
          and(
            brandProblem.answerable.eq(true),
            brandProblem.language.eq(language),
            brandProblem.starterPosition.isNotNull(),
          ),
        )
        .orderBy((brandProblem) => brandProblem.starterPosition.asc())
        .select("id", "title"),
    )
    .include("brandSite")
    .include("courses", (coursesRows) =>
      coursesRows
        .where(getProductCourseWhere(language))
        .orderBy([
          (coursesRow) => coursesRow.createdAt.desc(),
          (coursesRow) => coursesRow.id.desc(),
        ])
        .limit(MAX_COURSES)
        .select("id", "slug", "title"),
    )
    .include("products", (productsRows) =>
      productsRows.orderBy((productsRow) => productsRow.id.asc()).select("id", "name"),
    )
    .first();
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

  const shared = { courses, id, name, products, slug };

  if (brandSite?.claimedAt && brandSite.state === "ready") {
    const [page] = brand.brandPages;

    return {
      ...shared,
      color: brandSite.color,
      domain: brand.domain,
      example: page?.example ?? null,
      kind: "company",
      line: getPageLine(page),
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
