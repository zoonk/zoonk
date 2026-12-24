import "server-only";
import { and, prisma } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { isSitemapPage } from "./sitemap-page-ids";
import { warnIfSitemapPageIsFull } from "./sitemap-pages";

type SitemapMindMap = { language: string; slug: string; updatedAt: Date };

/** Only maps search engines may list (`listedAt`): checked, general and asked for more than once. */
async function listSitemapMindMapPage(page: number): Promise<SitemapMindMap[]> {
  "use cache";
  cacheLife("days");

  const maps = await prisma.orm.public.MindMap.where((row) =>
    and(row.listedAt.isNotNull(), row.slug.isNotNull(), row.visibility.eq("public")),
  )
    .orderBy((row) => row.id.asc())
    .select("language", "slug", "updatedAt")
    .all();

  warnIfSitemapPageIsFull({ page, resource: "mind-maps", rows: maps.length });

  return maps.flatMap(({ slug, ...map }) => (slug ? [{ ...map, slug }] : []));
}

export async function listSitemapMindMaps(page: number): Promise<SitemapMindMap[]> {
  return isSitemapPage({ page, resource: "mind-maps" }) ? listSitemapMindMapPage(page) : [];
}
