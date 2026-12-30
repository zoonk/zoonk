import { listSitemapBrands } from "@/data/sitemaps/brands";
import { getSitemapPageIds } from "@/data/sitemaps/sitemap-page-ids";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type MetadataRoute } from "next";

export function generateSitemaps() {
  return getSitemapPageIds("brands").map((id) => ({ id }));
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const brands = await listSitemapBrands(Number(await props.id));

  return brands.map(({ language, slug }) => ({
    url: getLocalizedUrl({ href: `/b/${slug}`, language }),
  }));
}
