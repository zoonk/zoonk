import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type Filter, type Product, and, or, prisma, related } from "@zoonk/db";
import { listCoursesBehind } from "./course-release";
import { pickCurrentRelease, pickNewestByVersion } from "./current-release";
import { type ProductSourcesReading, readSourceVersions } from "./read-product-sources";
import { saveProductReleases } from "./save-product-research";

export type ReleasesReading = Pick<ProductSourcesReading, "provenance" | "releases"> & {
  contentHash: string;
  productId: string;
  sourceId: string;
};

/** A company that runs its page still hears of its new releases, and decides on them itself. */
const PAGE_NOT_REMOVED: Filter<"Organization"> = (organization) =>
  or(
    organization.brandSite.none(),
    organization.brandSite.some((site) => site.removedAt.isNull()),
  );

/** The page's text with its hash, so every retry reads and records the same version. */
export type UnreadReleasesPage = {
  brand: string;
  contentHash: string;
  language: string;
  name: string;
  organizationId: string;
  productId: string;
  sourceId: string;
  text: string;
  title: string;
  url: string;
};

/** A page is read once its releases were saved from its hash or a reading of it failed for good. */
export function isReleasesPageUnread({
  contentHash,
  product,
}: {
  contentHash: string;
  product: Pick<Product, "releasesHash" | "unreadableReleasesHash">;
}): boolean {
  return contentHash !== product.releasesHash && contentHash !== product.unreadableReleasesHash;
}

/**
 * Internal workflow bridge for research's refresh of a stale product and the freshness check: a
 * known product's releases page when its text is unread, whether this run or an earlier one saved
 * it. Null when it's read already.
 */
export async function findUnreadReleasesPage(
  productId: string,
): Promise<UnreadReleasesPage | null> {
  const product = await prisma.orm.public.Product.where((row) =>
    and(row.archivedAt.isNull(), row.id.eq(productId), row.organization.some(PAGE_NOT_REMOVED)),
  )
    .select("name", "organizationId", "releasesHash", "unreadableReleasesHash")
    .include("organization", (organization) => organization.select("name"))
    .include("releasesSource", (releasesSource) =>
      releasesSource.select("contentHash", "extractedText", "id", "language", "title", "url"),
    )
    .first();

  const source = product?.releasesSource;

  if (
    !product ||
    !source?.extractedText ||
    !source.url ||
    !isReleasesPageUnread({ contentHash: source.contentHash, product })
  ) {
    return null;
  }

  return {
    brand: related(product.organization).name,
    contentHash: source.contentHash,
    language: source.language,
    name: product.name,
    organizationId: product.organizationId,
    productId,
    sourceId: source.id,
    text: source.extractedText,
    title: source.title,
    url: source.url,
  };
}

/** Internal workflow bridge: one model call over the page `findUnreadReleasesPage` found. */
export async function readReleasesPage({
  analytics,
  page,
  release,
  serviceTier,
}: {
  analytics?: AiGenerationContext;
  page: UnreadReleasesPage;
  /** A release the learner named, so the reading looks for it even past the newest ones. */
  release: string | null;
  serviceTier?: ServiceTier;
}): Promise<ReleasesReading> {
  const reading = await readSourceVersions({
    analytics,
    hints: { brand: page.brand, name: page.name, release },
    known: true,
    language: page.language,
    products: {
      own: (product) => product.id.eq(page.productId),
      siblings: (product) =>
        and(product.id.neq(page.productId), product.organizationId.eq(page.organizationId)),
    },
    serviceTier,
    sources: [{ ...page, id: page.sourceId, isReleasesPage: true }],
  });

  return {
    contentHash: page.contentHash,
    productId: page.productId,
    provenance: reading.provenance,
    releases: reading.releases,
    sourceId: page.sourceId,
  };
}

/** Internal workflow bridge: a reading of the page failed after its retries in a way no retry fixes. */
export async function recordUnreadableReleasesPage({
  contentHash,
  productId,
}: Pick<UnreadReleasesPage, "contentHash" | "productId">): Promise<void> {
  await prisma.orm.public.Product.where((row) =>
    and(row.id.eq(productId), row.organization.some(PAGE_NOT_REMOVED)),
  ).updateAndCount({ unreadableReleasesHash: contentHash });
}

/**
 * Internal workflow bridge. Saves the releases read from the page with the hash they were read
 * from, and returns the product's main courses now behind that a learner follows.
 */
export async function saveReadReleases({
  contentHash,
  productId,
  provenance,
  releases,
  sourceId,
}: ReleasesReading): Promise<string[]> {
  await saveProductReleases({
    productId,
    reading: { provenance, releases, releasesHash: contentHash, releasesSourceId: sourceId },
  });

  return listCoursesBehind({ productId });
}

/**
 * Internal workflow bridge for the releases reading. When the product's releases have no current
 * one (none dated, or none out yet), its newest listed release whose own page, which often dates
 * it, was never looked up (`recordReleasePageSearched`), with the pages' language.
 */
export async function findNewestReleaseSearch(
  productId: string,
): Promise<{ language: string; release: string; releaseId: string } | null> {
  const product = await prisma.orm.public.Product.where((row) =>
    and(row.id.eq(productId), row.organization.some(PAGE_NOT_REMOVED)),
  )
    .select("id")
    .include("releases", (releasesRow) =>
      releasesRow.select(
        "id",
        "name",
        "pageSearchedAt",
        "releasedAt",
        "releasedMonthOnly",
        "version",
      ),
    )
    .include("releasesSource", (releasesSource) => releasesSource.select("language"))
    .include("websiteSource", (websiteSource) => websiteSource.select("language"))
    .first();

  const releases = product?.releases ?? [];
  const isCurrent = pickCurrentRelease({ now: new Date(), releases }) !== null;
  const newest = isCurrent ? null : pickNewestByVersion(releases);
  const language = product?.releasesSource?.language ?? product?.websiteSource?.language;

  return newest && !newest.pageSearchedAt && language
    ? { language, release: newest.name, releaseId: newest.id }
    : null;
}

/**
 * Internal workflow bridge: a lookup of the release's page finished, with a reading or a failure no
 * retry fixes, so a page that dates nothing isn't paid for again.
 */
export async function recordReleasePageSearched(releaseId: string): Promise<void> {
  await prisma.orm.public.ProductRelease.where((row) =>
    and(
      row.id.eq(releaseId),
      row.product.some((product) => product.organization.some(PAGE_NOT_REMOVED)),
    ),
  ).updateAndCount({ pageSearchedAt: new Date() });
}
