import { readPathUnder } from "../../../library/products/site-addresses";

/** "fr", "pt-BR", "zh_hans": one part of an address. */
const LANGUAGE = /^(?<language>[a-z]{2})(?<region>[-_][a-z]{2,4})?$/iu;
const languageNames = new Intl.DisplayNames(["en"], { fallback: "none", type: "language" });

type Placed = {
  /** Null for a page whose address names no language. */
  language: string | null;
  /** What comes before the language, the same for every translation of a site. */
  before: string;
  hasRegion: boolean;
  /** The address as it is without its language. */
  plain: string;
};

function place(path: string): Placed {
  const parts = path.split("/").filter(Boolean);
  const matches = parts.map((part) => LANGUAGE.exec(part)?.groups);

  const index = matches.findIndex(
    (groups) => groups?.language && languageNames.of(groups.language.toLowerCase()),
  );

  const found = matches[index];

  return {
    before: parts.slice(0, Math.max(0, index)).join("/"),
    hasRegion: Boolean(found?.region),
    language: found?.language?.toLowerCase() ?? null,
    plain: parts.filter((_part, position) => position !== index).join("/"),
  };
}

/**
 * The pages of `addresses` without their translations, so a help center in ten languages doesn't
 * fill the page limit with one page ten times. "/it/" is Italian only where the site has the same
 * page or section in `language` beside it, and a computing section anywhere else. `among` is
 * everything known of the site.
 */
export function withoutTranslations({
  addresses,
  among,
  base,
  language,
}: {
  addresses: readonly string[];
  among: readonly string[];
  base: string;
  language: string;
}): string[] {
  const read = (url: string) => place(readPathUnder({ base, url }) ?? "");
  const known = among.map((url) => read(url));
  const plain = new Set(known.filter((page) => !page.language).map((page) => page.plain));

  const own = new Set(
    known.filter((page) => page.language === language).map((page) => page.before),
  );

  // The address itself is one, and says nothing about the rest.
  const hasPlainPages = plain.size > 1;

  return addresses.filter((url) => {
    const page = read(url);

    if (page.language === null || page.language === language) {
      return true;
    }

    const hasOriginal =
      own.has(page.before) ||
      (page.plain !== "" && plain.has(page.plain)) ||
      (page.hasRegion && hasPlainPages);

    return !hasOriginal;
  });
}
