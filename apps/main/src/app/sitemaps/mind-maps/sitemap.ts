import { listSitemapMindMaps } from "@/data/sitemaps/mind-maps";
import { getSitemapPageIds } from "@/data/sitemaps/sitemap-page-ids";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type MetadataRoute } from "next";

export function generateSitemaps() {
  return getSitemapPageIds("mind-maps").map((id) => ({ id }));
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const maps = await listSitemapMindMaps(Number(await props.id));

  return maps.map(({ language, slug, updatedAt }) => ({
    lastModified: updatedAt,
    url: getLocalizedUrl({ href: `/map/${slug}`, language }),
  }));
}
