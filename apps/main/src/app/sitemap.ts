import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { MARKETING_PATHS } from "@/lib/public/marketing-pages";
import { listBrands } from "@zoonk/core/brands/directory/list-brands";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

const STATIC_PATHS = ["/start", "/privacy", "/terms", "/commercial-disclosure"];

const LOCALIZED_PATHS = [
  "/",
  "/pricing",
  "/download",
  ...MARKETING_PATHS,
  "/brands",
  "/courses",
  ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
];

function getLocalizedEntries(language: SupportedLocale): MetadataRoute.Sitemap {
  return LOCALIZED_PATHS.map((href) => ({ url: getLocalizedUrl({ href, language }) }));
}

/** A company's page is in the languages it writes in, and one nobody claimed in its courses'. */
async function getBrandEntries(language: SupportedLocale): Promise<MetadataRoute.Sitemap> {
  const brands = await listBrands({ language });

  return brands
    .filter(({ isClaimed, line }) => !isClaimed || line !== null)
    .map(({ slug }) => ({ url: getLocalizedUrl({ href: `/b/${slug}`, language }) }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const brands = await Promise.all(SUPPORTED_LOCALES.map((locale) => getBrandEntries(locale)));

  return [
    ...STATIC_PATHS.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...SUPPORTED_LOCALES.flatMap((locale) => getLocalizedEntries(locale)),
    ...brands.flat(),
  ];
}
