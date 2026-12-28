import "server-only";
import { type Filter, asc, db, getListedCourseWhere } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { cacheTag } from "next/cache";
import { BRAND_LIST_CACHE_TAG, COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { NOT_PRIVATE } from "../sites/private-site";
import { findSubscribedBrands } from "../sites/subscription";
import { productsIn, toListedProduct } from "./_utils/listed-products";
import { offersLanguage } from "./_utils/offered-language";
import { getPageLine } from "./_utils/page-line";
import { getZoonkCourseWhere } from "./_utils/zoonk-courses";
import { getBrandWords } from "./brand-words";
import { type BrandProductSummary, type BrandSummary } from "./contract";

export type PublicBrand = BrandSummary & {
  isListed: boolean;
  productNames: string[];
  products: BrandProductSummary[];
};

/** A private draft or a page taken down stays hidden even when a job points to it. */
export function getPublicBrandWhere(language?: string) {
  return {
    AND: [
      {
        OR: [{ brandSite: false }, { brandSite: { ...NOT_PRIVATE, removedAt: { isNull: true } } }],
      },
      {
        OR: [
          { brandSite: { claimedAt: { isNotNull: true } } },
          { brandLookups: true },
          { courses: getZoonkCourseWhere(language) },
        ],
      },
    ],
    kind: "brand",
    slug: { ne: AI_ORG_SLUG },
  } satisfies Filter<"organizations">;
}

export function toSummary({
  isListed: _isListed,
  productNames: _productNames,
  products: _products,
  ...brand
}: PublicBrand): BrandSummary {
  return brand;
}

function rank({ isClaimed, isVerified }: BrandSummary): number {
  return Number(isClaimed) + Number(isVerified);
}

async function readBrands({
  language,
  which = {},
}: {
  language: string;
  which?: Filter<"organizations">;
}): Promise<PublicBrand[]> {
  const brands = await db.query.organizations.findMany({
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { AND: [getPublicBrandWhere(language), which] },
    with: {
      brandOpenings: { columns: { id: true }, limit: 1, where: { status: "open" } },
      brandPages: {
        columns: { line: true },
        where: { language, organization: offersLanguage(language) },
      },
      brandSite: { columns: { claimedAt: true, color: true, state: true } },
      courses: { columns: { id: true }, limit: 1, where: getListedCourseWhere({ language }) },
      products: productsIn(language),
    },
  });

  // Of a page made and not claimed yet, nothing of the company's own shows here.
  const isClaimed = ({ brandSite }: Pick<(typeof brands)[number], "brandSite">) =>
    Boolean(brandSite?.claimedAt && brandSite.state === "ready");

  const claimed = brands.filter((brand) => isClaimed(brand));
  const subscribed = await findSubscribedBrands(claimed.map(({ id }) => id));

  return brands
    .map(({ products: offered, ...brand }) => {
      const products = offered.map((product) => toListedProduct(product));

      return {
        color: brand.brandSite?.color ?? brand.logoColor,
        domain: brand.domain,
        id: brand.id,
        isClaimed: isClaimed(brand),
        isListed:
          products.length > 0 ||
          brand.courses.length > 0 ||
          (isClaimed(brand) && brand.brandOpenings.length > 0),
        isVerified: brand.domain !== null && subscribed.has(brand.id),
        line: getPageLine({ page: brand.brandPages[0], products }),
        logo: brand.logo,
        name: brand.name,
        productNames: products.map(({ name }) => name),
        products,
        slug: brand.slug,
      };
    })
    .toSorted((one, other) => rank(other) - rank(one));
}

/**
 * Every brand with a page: the companies that subscribe, then the ones that only claimed theirs, then
 * brands Zoonk wrote about, each group by name.
 */
export async function listPublicBrands({ language }: { language: string }): Promise<PublicBrand[]> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, BRAND_LIST_CACHE_TAG);

  return readBrands({ language });
}

/**
 * These brands, and the ones that make these products, read now: `listPublicBrands` is kept, so one that
 * just got its page may not be in it yet.
 */
export async function readBrandsOf({
  brandIds,
  language,
  productIds,
}: {
  brandIds: readonly string[];
  language: string;
  productIds: readonly string[];
}): Promise<PublicBrand[]> {
  return brandIds.length + productIds.length > 0
    ? readBrands({
        language,
        which: {
          OR: [{ id: { in: [...brandIds] } }, { products: { id: { in: [...productIds] } } }],
        },
      })
    : [];
}

export async function listBrands({ language }: { language: string }) {
  return searchBrands({ language });
}

export async function searchBrands({ language, query }: { language: string; query?: string }) {
  const brands = await listPublicBrands({ language });
  const words = normalizeString(query ?? "");

  return words
    ? brands.filter((brand) => getBrandWords(brand).includes(words))
    : brands.filter((brand) => brand.isListed);
}

type FoundProduct = BrandProductSummary & { brand: Pick<BrandSummary, "name" | "slug"> };

/** What a search for a few words opens: the brands with that name, and the products with it. */
export async function searchBrandsAndProducts({
  language,
  limit,
  query,
}: {
  language: string;
  limit: number;
  query: string;
}): Promise<{ brands: BrandSummary[]; products: FoundProduct[] }> {
  const words = normalizeString(query);

  if (!words) {
    return { brands: [], products: [] };
  }

  const listed = await listPublicBrands({ language });
  const isFound = ({ name }: { name: string }) => normalizeString(name).includes(words);

  return {
    brands: listed
      .filter((brand) => isFound(brand))
      .slice(0, limit)
      .map((brand) => toSummary(brand)),
    products: listed
      .flatMap(({ name, products, slug }) =>
        products
          .filter((product) => isFound(product))
          .map((product) => ({ ...product, brand: { name, slug } })),
      )
      .slice(0, limit),
  };
}
