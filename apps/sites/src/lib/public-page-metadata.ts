import "server-only";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getMarkdownAlternate } from "@zoonk/page-markdown/site";
import { getPageAlternates } from "@zoonk/utils/page-alternates";
import { SHARE_CARD_SIZE } from "@zoonk/utils/share-card";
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
  hasText = false,
  path,
  paths,
  shared = {},
  site,
  title,
}: {
  description?: string;
  fullTitle?: boolean;
  /** An AI agent reads it as text at the same address with `.md`. */
  hasText?: boolean;
  path: string;
  /** Where the page is in each language that has it, for one whose address changes with the language. */
  paths?: Record<string, string>;
  shared?: Record<string, string>;
  site: LiveSite;
  title: string;
}): Promise<Metadata> {
  const shown = fullTitle ? { absolute: title } : title;

  if (!site.claimed) {
    return { robots: { follow: false, index: false }, title: shown };
  }

  const locale = await getAppLocale();
  const languages = getSiteLanguages(site).filter((language) => !paths || paths[language]);
  const [main = locale] = languages;

  const at = (language: string) =>
    `https://${site.canonicalHost}${getPathname({ href: paths?.[language] ?? path, locale: language })}`;

  const alternates = getPageAlternates({
    at,
    // A page shown in a language it isn't written in is found at the one it is.
    locale: !paths || paths[locale] ? locale : main,
    locales: languages,
  });

  return {
    alternates: {
      ...alternates,
      ...(hasText && { types: getMarkdownAlternate(alternates.canonical) }),
    },
    description,
    openGraph: {
      description,
      images: [
        {
          ...SHARE_CARD_SIZE,
          alt: site.name,
          url: getPathname({
            forcePrefix: true,
            href: { pathname: "/share-card", query: shared },
            locale,
          }),
        },
      ],
      siteName: site.name,
      title,
      type: "website",
      url: alternates.canonical,
    },
    title: shown,
    twitter: { card: "summary_large_image" },
  };
}
