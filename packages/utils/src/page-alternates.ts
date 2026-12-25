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
