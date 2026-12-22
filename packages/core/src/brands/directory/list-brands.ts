import "server-only";
import { getListedCourseWhere, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { BRAND_LIST_CACHE_TAG, COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { findSubscribedBrands } from "../sites/subscription";
import { getPageLine } from "./_utils/page-line";
import { type BrandSummary } from "./contract";

/** The brand with the folded words a search matches, its products included. */
type ListedBrand = BrandSummary & { match: string };

/** A course written as one problem's or one opening's answer isn't a course about the product. */
export function getProductCourseWhere(language?: string) {
  return getListedCourseWhere({
    brandOpenings: { none: {} },
    brandProblems: { none: {} },
    language,
  });
}

const byName = { name: "asc" } as const;

function findCompanies(language: string) {
  return prisma.organization.findMany({
    include: {
      brandPages: { where: { language } },
      brandSite: true,
      products: { orderBy: byName, select: { name: true } },
    },
    orderBy: [byName, { id: "asc" }],
    where: {
      brandSite: { claimedAt: { not: null }, removedAt: null, state: "ready" },
      kind: "brand",
      slug: { not: AI_ORG_SLUG },
    },
  });
}

/**
 * Brands nobody claimed, by the courses we wrote about their products. A page made and not claimed
 * yet is private, so nothing here reads it.
 */
function findZoonkBrands(language: string) {
  return prisma.organization.findMany({
    include: { products: { orderBy: byName, select: { name: true } } },
    orderBy: [byName, { id: "asc" }],
    where: {
      OR: [{ brandSite: null }, { brandSite: { claimedAt: null, removedAt: null } }],
      courses: { some: getProductCourseWhere(language) },
      kind: "brand",
      slug: { not: AI_ORG_SLUG },
    },
  });
}

function getMatch(brand: { name: string; products: { name: string }[] }): string {
  return normalizeString([brand.name, ...brand.products.map(({ name }) => name)].join(" "));
}

/** Every brand people can find: companies that subscribe first, then brands Zoonk wrote about. */
export async function listBrands({ language }: { language: string }): Promise<ListedBrand[]> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, BRAND_LIST_CACHE_TAG);

  const [companies, zoonkBrands] = await Promise.all([
    findCompanies(language),
    findZoonkBrands(language),
  ]);

  const subscribed = await findSubscribedBrands(companies.map(({ id }) => id));

  return [
    ...companies
      .filter(({ id }) => subscribed.has(id))
      .map((company) => ({
        color: company.brandSite?.color ?? null,
        domain: company.domain,
        id: company.id,
        kind: "company" as const,
        line: getPageLine(company.brandPages[0]),
        logo: company.logo,
        match: getMatch(company),
        name: company.name,
        slug: company.slug,
      })),
    ...zoonkBrands.map((brand) => ({
      color: null,
      domain: null,
      id: brand.id,
      kind: "zoonk" as const,
      line: null,
      logo: null,
      match: getMatch(brand),
      name: brand.name,
      slug: brand.slug,
    })),
  ];
}

export async function searchBrands({ language, query }: { language: string; query?: string }) {
  const brands = await listBrands({ language });
  const words = normalizeString(query ?? "");
  return words ? brands.filter((brand) => brand.match.includes(words)) : brands;
}
