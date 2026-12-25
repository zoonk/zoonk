import "server-only";
import { type Filter, asc, db, getListedCourseWhere } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeForSearch } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { BRAND_LIST_CACHE_TAG, COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { NOT_PRIVATE } from "../sites/private-site";
import { findSubscribedBrands } from "../sites/subscription";
import { getPageLine } from "./_utils/page-line";
import { getBrandWords } from "./brand-words";
import { type BrandSummary } from "./contract";

/** `isListed` is false for a company that doesn't subscribe: it has a page, and no list offers it. */
export type PublicBrand = BrandSummary & { isListed: boolean; productNames: string[] };

/** A course written as one problem's or one opening's answer isn't a course about the product. */
export function getProductCourseWhere(language?: string) {
  return getListedCourseWhere({
    brandOpenings: false,
    brandProblems: false,
    ...(language && { language }),
  });
}

const byName = { name: "asc" } as const;

/**
 * Brands with a page anyone can open: a company's own once it's claimed and written, or the courses
 * we wrote about its products. A page nobody claimed is private, and one taken down stays down.
 */
export function getPublicBrandWhere(language?: string) {
  return {
    OR: [
      {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true }, state: "ready" },
      },
      {
        OR: [{ brandSite: false }, { brandSite: { ...NOT_PRIVATE, removedAt: { isNull: true } } }],
        courses: getProductCourseWhere(language),
      },
    ],
    kind: "brand",
    slug: { ne: AI_ORG_SLUG },
  } satisfies Filter<"organizations">;
}

/** Every brand with a page: companies first, then brands Zoonk wrote about, each group by name. */
export async function listPublicBrands({ language }: { language: string }): Promise<PublicBrand[]> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, BRAND_LIST_CACHE_TAG);

  const brands = await db.query.organizations.findMany({
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: getPublicBrandWhere(language),
    with: {
      brandPages: { where: { language } },
      brandSite: true,
      products: {
        columns: { id: true, name: true },
        orderBy: byName,
        where: { archivedAt: { isNull: true } },
      },
    },
  });

  const companies = brands.filter(
    ({ brandSite }) => brandSite?.claimedAt && brandSite.state === "ready",
  );

  const subscribed = await findSubscribedBrands(companies.map(({ id }) => id));
  const companyIds = new Set(companies.map(({ id }) => id));

  return [
    ...companies.map((company) => ({
      color: company.brandSite?.color ?? null,
      domain: company.domain,
      id: company.id,
      isListed: subscribed.has(company.id),
      kind: "company" as const,
      line: getPageLine(company.brandPages[0], company.products),
      logo: company.logo,
      name: company.name,
      productNames: company.products.map(({ name }) => name),
      slug: company.slug,
    })),
    // Of a page made and not claimed yet, nothing shows here.
    ...brands
      .filter(({ id }) => !companyIds.has(id))
      .map((brand) => ({
        color: null,
        domain: null,
        id: brand.id,
        isListed: !brand.brandSite?.claimedAt,
        kind: "zoonk" as const,
        line: null,
        logo: null,
        name: brand.name,
        productNames: brand.products.map(({ name }) => name),
        slug: brand.slug,
      })),
  ];
}

/** Every brand people can find: companies that subscribe first, then brands Zoonk wrote about. */
export async function listBrands(place: { language: string }): Promise<PublicBrand[]> {
  const brands = await listPublicBrands(place);
  return brands.filter(({ isListed }) => isListed);
}

export async function searchBrands({ language, query }: { language: string; query?: string }) {
  const brands = await listBrands({ language });
  const words = normalizeForSearch(query ?? "");
  return words ? brands.filter((brand) => getBrandWords(brand).includes(words)) : brands;
}
