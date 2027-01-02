/** A page's own address and the same page in each of its languages, the default one first, for search engines. */
export function getPageAlternates<Locale extends string>({
  at,
  locale,
  locales,
}: {
  at: (locale: Locale) => string;
  locale: Locale;
  locales: readonly Locale[];
}) {
  const [main = locale] = locales;

  return {
    canonical: at(locale),
    languages: {
      ...Object.fromEntries(locales.map((language) => [language, at(language)])),
      "x-default": at(main),
    },
  };
}

/** Every page in each of its languages, as a sitemap lists them. */
export function listSitemapPages<Locale extends string, Page>({
  getAlternates,
  locales,
  pages,
}: {
  getAlternates: (page: {
    href: Page;
    locale: Locale;
  }) => ReturnType<typeof getPageAlternates<Locale>>;
  locales: readonly Locale[];
  pages: readonly Page[];
}) {
  return locales.flatMap((locale) =>
    pages.map((href) => {
      const { canonical, languages } = getAlternates({ href, locale });
      return { alternates: { languages }, url: canonical };
    }),
  );
}
