import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { readProductPages } from "@zoonk/ai/tasks/research/read-product-pages";
import { type ProductHints } from "@zoonk/ai/tasks/research/source-research-plan";
import { type Filter, and, listOf, not, prisma } from "@zoonk/db";
import { whereProductNamed } from "./named-product";
import { toNameKey } from "./product-keys";
import { type CheckedProductReading, checkProductReading } from "./product-reading";
import { toRegistrableDomain } from "./registrable-domain";

/** The name keys, names and aliases, of the products `where` finds. */
async function listProductKeys(where: Filter<"Product">): Promise<string[]> {
  const products = await prisma.orm.public.Product.where(where)
    .select("aliases", "normalizedName")
    .all();

  return products.flatMap((product) => [product.normalizedName, ...listOf(product.aliases)]);
}

type ReadSource = {
  contentHash: string;
  id: string;
  /** The brand's own page when the product's site is on another domain (`ReadProductPage`). */
  isBrandPage?: boolean;
  /** Research chose and verified it as the product's releases page, or its named release's page. */
  isReleasesPage: boolean;
  text: string;
  title: string;
  url: string;
};

/**
 * When the product's site is on another domain than its brand's, the brand's pages are its homepage
 * or the page that proved the tie, and every page on the brand's domain, such as its docs.
 */
function isBrandSide({
  brand,
  id,
  url,
}: {
  brand: BrandSide | undefined;
  id: string;
  url: string;
}): boolean {
  return (
    brand !== undefined && (brand.pageIds.includes(id) || toRegistrableDomain(url) === brand.domain)
  );
}

type BrandSide = { domain: string; pageIds: readonly string[] };

async function loadReadSources({
  brand,
  releasesPageIds,
  sourceIds,
}: {
  brand?: BrandSide;
  releasesPageIds: readonly string[];
  sourceIds: readonly string[];
}): Promise<ReadSource[]> {
  const rows = await prisma.orm.public.Source.where((row) => row.id.in([...sourceIds]))
    .select("contentHash", "extractedText", "id", "title", "url")
    .all();

  return sourceIds.flatMap((id) => {
    const row = rows.find((source) => source.id === id);

    return row?.extractedText && row.url
      ? [
          {
            contentHash: row.contentHash,
            id,
            isBrandPage: isBrandSide({ brand, id, url: row.url }),
            isReleasesPage: releasesPageIds.includes(id),
            text: row.extractedText,
            title: row.title,
            url: row.url,
          },
        ]
      : [];
  });
}

export type ProductSourcesReading = Omit<CheckedProductReading, "releases"> & {
  /** Each release with the source its passage was found in. */
  releases: (CheckedProductReading["releases"][number] & { sourceId: string })[];
  /** Each read source's hash, so a releases page's hash is the one its releases came from. */
  hashes: Record<string, string>;
  provenance: Awaited<ReturnType<typeof readProductPages>>["provenance"];
};

type ReadInput = {
  analytics?: AiGenerationContext;
  hints: ProductHints;
  /** The product is saved already, so only its releases are read. */
  known?: boolean;
  /** The pages' language, which names their months. */
  language: string;
  serviceTier?: ServiceTier;
};

/**
 * Internal workflow bridge for research: one model call over stored official pages, keeping only
 * the claims their pages state (`checkProductReading`).
 */
export async function readProductSources({
  brandDomain,
  brandPageIds = [],
  productDomain,
  releasesPageIds,
  sourceIds,
  ...input
}: ReadInput & {
  /** The brand's domain, whose saved products tell this product's names from its siblings'. */
  brandDomain: string;
  /** The brand's homepage or the page that proved the tie, as stored. */
  brandPageIds?: readonly string[];
  /** The product site's domain; on another domain than the brand's, the brand's pages are told apart. */
  productDomain?: string;
  releasesPageIds: readonly string[];
  sourceIds: readonly string[];
}): Promise<ProductSourcesReading> {
  const brand =
    productDomain && productDomain !== brandDomain
      ? { domain: brandDomain, pageIds: brandPageIds }
      : undefined;

  const sources = await loadReadSources({ brand, releasesPageIds, sourceIds });

  const isNamed = whereProductNamed(toNameKey(input.hints.name));

  return readSourceVersions({
    ...input,
    products: {
      own: (product, tools) =>
        and(isNamed(product, tools), product.organization.some({ domain: brandDomain })),
      siblings: (product, tools) =>
        and(not(isNamed(product, tools)), product.organization.some({ domain: brandDomain })),
    },
    sources,
  });
}

/** Internal workflow bridge for the freshness check: reads these versions of the pages. */
export async function readSourceVersions({
  analytics,
  hints,
  known = false,
  language,
  products,
  serviceTier,
  sources,
}: ReadInput & {
  /** The product as saved, if it is, and the brand's other saved products. */
  products: { own: Filter<"Product">; siblings: Filter<"Product"> };
  sources: readonly ReadSource[];
}): Promise<ProductSourcesReading> {
  const [{ data, provenance }, productKeys, siblingKeys] = await Promise.all([
    readProductPages({
      analytics,
      hints,
      known,
      pages: sources.map(({ text, title, url }) => ({ text, title, url })),
      serviceTier,
    }),
    listProductKeys(products.own),
    listProductKeys(products.siblings),
  ]);

  const checked = checkProductReading({
    pages: sources.map(({ isBrandPage, isReleasesPage, text }) => ({
      isBrandPage,
      isReleasesPage,
      language,
      text,
    })),
    productKeys,
    productName: hints.name,
    reading: data,
    siblingKeys,
  });

  return {
    ...checked,
    hashes: Object.fromEntries(sources.map((source) => [source.id, source.contentHash])),
    provenance,
    releases: checked.releases.flatMap((release) => {
      const source = sources[release.document - 1];
      return source ? [{ ...release, sourceId: source.id }] : [];
    }),
  };
}
