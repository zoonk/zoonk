import "server-only";
import { type Filter, and, getListedCourseWhere, or, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { BRAND_LIST_CACHE_TAG, COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { findSubscribedBrands } from "../sites/subscription";
import { getPageLine } from "./_utils/page-line";
import { getBrandWords } from "./brand-words";
import { type BrandSummary } from "./contract";

/** `isListed` is false for a company that doesn't subscribe: it has a page, and no list offers it. */
export type PublicBrand = BrandSummary & { isListed: boolean; productNames: string[] };

/** A course written as one problem's or one opening's answer isn't a course about the product. */
export function getProductCourseWhere(language?: string): Filter<"Course"> {
  return getListedCourseWhere((course) =>
    and(
      course.brandOpenings.none(),
      course.brandProblems.none(),
      ...(language === undefined ? [] : [course.language.eq(language)]),
    ),
  );
}

/**
 * Brands with a page anyone can open: a company's own once it's claimed and written, or the courses
 * we wrote about its products. A page nobody claimed is private, and one taken down stays down.
 */
export function getPublicBrandWhere(language?: string): Filter<"Organization"> {
  return (row) =>
    and(
      or(
        row.brandSite.some((brandSite) =>
          and(
            brandSite.claimedAt.isNotNull(),
            brandSite.removedAt.isNull(),
            brandSite.state.eq("ready"),
          ),
        ),
        and(
          or(
            row.brandSite.none(),
            row.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
          ),
          row.courses.some(getProductCourseWhere(language)),
        ),
      ),
      row.kind.eq("brand"),
      row.slug.neq(AI_ORG_SLUG),
    );
}

/** Every brand with a page: companies first, then brands Zoonk wrote about, each group by name. */
export async function listPublicBrands({ language }: { language: string }): Promise<PublicBrand[]> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, BRAND_LIST_CACHE_TAG);

  const brands = await prisma.orm.public.Organization.where(getPublicBrandWhere(language))
    .include("brandPages", (pages) => pages.where({ language }))
    .include("brandSite")
    .include("products", (products) =>
      products.orderBy((product) => product.name.asc()).select("name"),
    )
    .orderBy([(brand) => brand.name.asc(), (brand) => brand.id.asc()])
    .all();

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
      line: getPageLine(company.brandPages[0]),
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
  const words = normalizeString(query ?? "");
  return words ? brands.filter((brand) => getBrandWords(brand).includes(words)) : brands;
}
