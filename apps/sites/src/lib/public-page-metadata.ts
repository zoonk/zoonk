import "server-only";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getSiteLanguages } from "./site";

/**
 * How a claimed company's page is found: at its one address, its own domain first, in each language
 * it offers. A page nobody has claimed is never found at all. `fullTitle` is a title that already
 * names the company.
 */
export async function getPublicPageMetadata({
  description,
  fullTitle = false,
  path,
  site,
  title,
}: {
  description?: string;
  fullTitle?: boolean;
  path: string;
  site: LiveSite;
  title: string;
}): Promise<Metadata> {
  const shown = fullTitle ? { absolute: title } : title;

  if (!site.claimed) {
    return { robots: { follow: false, index: false }, title: shown };
  }

  const locale = await getAppLocale();
  const languages = getSiteLanguages(site);
  const [main = locale] = languages;

  const at = (language: string) =>
    `https://${site.canonicalHost}${getPathname({ href: path, locale: language })}`;

  return {
    alternates: {
      canonical: at(locale),
      languages: {
        ...Object.fromEntries(languages.map((language) => [language, at(language)])),
        "x-default": at(main),
      },
    },
    description,
    openGraph: {
      description,
      images: [
        {
          alt: site.name,
          height: 630,
          url: getPathname({ forcePrefix: true, href: "/share-card", locale }),
          width: 1200,
        },
      ],
      siteName: site.name,
      title,
      type: "website",
      url: at(locale),
    },
    title: shown,
    twitter: { card: "summary_large_image" },
  };
}
