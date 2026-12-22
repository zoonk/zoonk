/**
 * The language a person would have read the page in. The site already moved someone whose language
 * it doesn't offer to its main one, so only then does their browser's own say more.
 */
export function pickReaderLanguage({
  asked,
  browser,
  offered,
}: {
  asked: string;
  browser: string;
  /** The first is the main one. */
  offered: readonly string[];
}): string {
  return asked === offered[0] && !offered.includes(browser) ? browser : asked;
}
