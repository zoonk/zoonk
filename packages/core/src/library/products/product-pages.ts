import "server-only";
import { type Filter, and, or, prisma } from "@zoonk/db";

/** The official pages products read: their site, docs, releases page and each release's page. */
export async function listProductPageIds(where: Filter<"Product">): Promise<string[]> {
  const products = await prisma.orm.public.Product.where(where)
    .select("docsSourceId", "releasesSourceId", "websiteSourceId")
    .include("releases", (releases) => releases.select("sourceId"))
    .all();

  const ids = products.flatMap((product) => [
    product.websiteSourceId,
    product.docsSourceId,
    product.releasesSourceId,
    ...product.releases.map((release) => release.sourceId),
  ]);

  return [...new Set(ids.filter((id) => id !== null))];
}

/** The products that read a page, the same pages `listProductPageIds` lists. */
export function readsProductPage(sourceId: string): Filter<"Product"> {
  return (row) =>
    or(
      row.websiteSourceId.eq(sourceId),
      row.docsSourceId.eq(sourceId),
      row.releasesSourceId.eq(sourceId),
      row.releases.some((release) => release.sourceId.eq(sourceId)),
    );
}

/**
 * The products whose freshness check reads this page: their releases page, or their docs when they
 * have none, as `findProductCheckedSourceId` schedules it.
 */
export function checksProductPage(sourceId: string): Filter<"Product"> {
  return (row) =>
    or(
      row.releasesSourceId.eq(sourceId),
      and(row.docsSourceId.eq(sourceId), row.releasesSourceId.isNull()),
    );
}
