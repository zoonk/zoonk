import { SUPPORTED_LOCALES } from "./locale";

const LANGUAGES = SUPPORTED_LOCALES.join("|");

/**
 * For a routing rule's `has`: the first language of ours in `Accept-Language`, which browsers send in
 * the visitor's order, as `:lang`. With `among`, only a visitor whose first one is among those
 * matches. Each skipped language takes its own spaces and comma, so a long header has one way to be
 * read.
 */
export function getVisitorLanguagePattern(among: readonly string[] = SUPPORTED_LOCALES): string {
  return String.raw`(?:(?!\s*(?:${LANGUAGES})\b)[^,]*,)*\s*(?<lang>${among.join("|")})\b.*`;
}
