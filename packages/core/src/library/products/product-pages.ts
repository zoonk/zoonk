import "server-only";
import { type Filter, db } from "@zoonk/db";

/** The official pages products read: their site, docs, releases page and each release's page. */
export async function listProductPageIds(where: Filter<"products">): Promise<string[]> {
  const products = await db.query.products.findMany({
    columns: { docsSourceId: true, releasesSourceId: true, websiteSourceId: true },
    where,
    with: { releases: { columns: { sourceId: true } } },
  });

  const ids = products.flatMap((product) => [
    product.websiteSourceId,
    product.docsSourceId,
    product.releasesSourceId,
    ...product.releases.map((release) => release.sourceId),
  ]);

  return [...new Set(ids.filter((id) => id !== null))];
}

/** The products that read a page, the same pages `listProductPageIds` lists. */
export function readsProductPage(sourceId: string): Filter<"products"> {
  return {
    OR: [
      { websiteSourceId: sourceId },
      { docsSourceId: sourceId },
      { releasesSourceId: sourceId },
      { releases: { sourceId } },
    ],
  };
}

/**
 * The products whose freshness check reads this page: their releases page, or their docs when they
 * have none, as `findProductCheckedSourceId` schedules it.
 */
export function checksProductPage(sourceId: string): Filter<"products"> {
  return {
    OR: [
      { releasesSourceId: sourceId },
      { docsSourceId: sourceId, releasesSourceId: { isNull: true } },
    ],
  };
}
