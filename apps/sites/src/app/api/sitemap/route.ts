import { getSiteLanguages } from "@/lib/site";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { listSiteNews, listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";

function escapeXml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Every public page of a claimed company, in each language it offers, at its one address. */
export async function GET() {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const { organizationId } = site;
  const languages = getSiteLanguages(site);
  const [language = "en"] = languages;

  const [products, news, jobs] = await Promise.all([
    listSiteProducts({ language, organizationId }),
    listSiteNews({ organizationId }),
    listBrandOpenings(site.slug),
  ]);

  const paths = [
    "/",
    ...(products.length > 0 ? ["/products"] : []),
    ...products.map((product) => `/products/${product.slug}`),
    ...(news.length > 0 ? ["/news"] : []),
    ...(jobs?.length ? ["/jobs", ...jobs.map((job) => `/jobs/${job.slug}`)] : []),
  ];

  const urls = languages.flatMap((locale) =>
    paths.map((href) => `https://${site.canonicalHost}${getPathname({ href, locale })}`),
  );

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `<url><loc>${escapeXml(url)}</loc></url>`),
    "</urlset>",
  ].join("\n");

  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
}
