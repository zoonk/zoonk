import "server-only";
import { db } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { isSitemapPage } from "./sitemap-page-ids";
import { warnIfSitemapPageIsFull } from "./sitemap-pages";

type SitemapMindMap = { language: string; slug: string; updatedAt: Date };

/** Only maps search engines may list (`listedAt`): checked, general and asked for more than once. */
async function listSitemapMindMapPage(page: number): Promise<SitemapMindMap[]> {
  "use cache";
  cacheLife("days");

  const maps = await db.query.mindMaps.findMany({
    columns: { language: true, slug: true, updatedAt: true },
    orderBy: { id: "asc" },
    where: { listedAt: { isNotNull: true }, slug: { isNotNull: true }, visibility: "public" },
  });

  warnIfSitemapPageIsFull({ page, resource: "mind-maps", rows: maps.length });

  return maps.flatMap(({ slug, ...map }) => (slug ? [{ ...map, slug }] : []));
}

export async function listSitemapMindMaps(page: number): Promise<SitemapMindMap[]> {
  return isSitemapPage({ page, resource: "mind-maps" }) ? listSitemapMindMapPage(page) : [];
}
