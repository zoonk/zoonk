type Facts = Readonly<Record<string, string>>;

/** A page of a public site, by its address in the default language ("/pricing"). */
export type MarkdownPage = {
  /** Lines for the top of the file that the page draws instead of saying, such as its currency. */
  facts?: (pageUrl: string) => Facts | Promise<Facts>;
  /** The Markdown we wrote ourselves, under `public`; the page is drawn from it. */
  file?: string;
  /** The page is the same text in every language, so it has one Markdown file. */
  oneLanguage?: true;
  /** The languages it exists in, when it isn't all of the site's. */
  locales?: readonly string[];
  path: string;
  /** The page whose address this one is served at, such as its prices in another currency. */
  variantOf?: string;
};

type MarkdownLink = { note?: string; title: string; url: string };

export type MarkdownGroup = {
  /** Addresses on other sites, for `llms.txt` only. */
  links?: readonly MarkdownLink[];
  pages: readonly MarkdownPage[];
  title: string;
};

/**
 * The public pages of an app that an AI agent can read as Markdown. The build writes each one's
 * file and `llms.txt` from the page's own HTML, and fails on a public page no list has.
 */
export type MarkdownSite = {
  /** `llms.txt` lists them in this order. */
  groups: readonly MarkdownGroup[];
  /** The default language first. A site in one language has no language in its addresses. */
  locales?: readonly string[];
  /** What the site's page titles end with: "Pricing | Zoonk". */
  name: string;
  /** Where a link starts something instead of leading to something to read. */
  starts: readonly string[];
  url: string;
  /** Static pages people can find that aren't for this: each path with everything under it. */
  without: readonly string[];
};

/** Written by the build, so it's never committed. Tests build without our prices, so theirs stay apart. */
export const MARKDOWN_FOLDER = process.env.E2E_TESTING === "true" ? "agents-e2e" : "agents";

export const MARKDOWN_TYPE = "text/markdown";

export function getPages({ groups }: Pick<MarkdownSite, "groups">): MarkdownPage[] {
  return groups.flatMap(({ pages }) => pages);
}

/** Whether a page has Markdown, by its address in any language. */
export function hasMarkdown(site: MarkdownSite, pathname: string): boolean {
  const [, language = ""] = pathname.split("/");
  const isLocalized = site.locales?.includes(language);
  const path = isLocalized ? pathname.slice(language.length + 1) || "/" : pathname;
  return getPages(site).some((page) => page.path === path);
}

/** A page's address without the slash that would end the home page's in a language ("/pt"). */
export function getPagePath({ locale, path }: { locale?: string; path: string }): string {
  const prefix = locale ? `/${locale}` : "";
  return path === "/" ? prefix || "/" : `${prefix}${path}`;
}

/** The Markdown address of a page, its own with `.md` at the end; the home page's is `/index.md`. */
export function getMarkdownUrl(pageUrl: string): string {
  const url = new URL(pageUrl);
  url.pathname = url.pathname === "/" ? "/index.md" : `${url.pathname}.md`;
  return url.toString();
}

/** What a page's metadata adds to its `alternates`, so an agent reading the HTML finds the Markdown. */
export function getMarkdownAlternate(pageUrl: string) {
  return { [MARKDOWN_TYPE]: getMarkdownUrl(pageUrl) };
}

/** What a page's metadata says of its address: its own, the same page in every language and its Markdown for AI agents. */
export function getPageAlternates<Locale extends string>({
  getUrl,
  locale,
  locales,
}: {
  /** The page's address in a language. */
  getUrl: (locale: Locale) => string;
  locale: Locale;
  /** The default language first, which a reader of any other gets. */
  locales: readonly [Locale, ...Locale[]];
}) {
  const canonical = getUrl(locale);

  return {
    canonical,
    languages: {
      ...Object.fromEntries(locales.map((language) => [language, getUrl(language)])),
      "x-default": getUrl(locales[0]),
    },
    types: getMarkdownAlternate(canonical),
  };
}

/** The addresses of the pages a site has in every language: each one's metadata, and all of them for the sitemap. */
export function createSiteAddresses<Locale extends string, Path extends string>({
  getUrl,
  locales,
  paths,
}: {
  getUrl: (page: { href: Path; locale: Locale }) => string;
  /** The default language first. */
  locales: readonly [Locale, ...Locale[]];
  paths: readonly Path[];
}) {
  const getAlternates = ({ href, locale }: { href: Path; locale: Locale }) =>
    getPageAlternates({
      getUrl: (language) => getUrl({ href, locale: language }),
      locale,
      locales,
    });

  const listPages = () =>
    locales.flatMap((locale) =>
      paths.map((href) => {
        const { canonical, languages } = getAlternates({ href, locale });
        return { alternates: { languages }, url: canonical };
      }),
    );

  return { getAlternates, listPages };
}
