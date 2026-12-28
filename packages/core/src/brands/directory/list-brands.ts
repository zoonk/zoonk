import "server-only";
import { type Filter, asc, db } from "@zoonk/db";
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
  productNames: string[];
  products: BrandProductSummary[];
};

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
        courses: getZoonkCourseWhere(language),
      },
    ],
    kind: "brand",
    slug: { ne: AI_ORG_SLUG },
  } satisfies Filter<"organizations">;
}

export function toSummary({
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
      brandPages: {
        columns: { line: true },
        where: { language, organization: offersLanguage(language) },
      },
      brandSite: true,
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
        color: isClaimed(brand) ? (brand.brandSite?.color ?? null) : null,
        domain: brand.domain,
        id: brand.id,
        isClaimed: isClaimed(brand),
        isVerified: brand.domain !== null && subscribed.has(brand.id),
        line: getPageLine({ page: brand.brandPages[0], products }),
        logo: isClaimed(brand) ? brand.logo : null,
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
export async function listBrands({ language }: { language: string }): Promise<PublicBrand[]> {
  "use cache";
  cacheTag(COURSE_LIST_CACHE_TAG, BRAND_LIST_CACHE_TAG);

  return readBrands({ language });
}

/**
 * These brands, and the ones that make these products, read now: `listBrands` is kept, so one that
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

export async function searchBrands({ language, query }: { language: string; query?: string }) {
  const brands = await listBrands({ language });
  const words = normalizeString(query ?? "");
  return words ? brands.filter((brand) => getBrandWords(brand).includes(words)) : brands;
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

  const listed = await listBrands({ language });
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
