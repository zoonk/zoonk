import { getContentLocale } from "@zoonk/utils/locale";

const BREAK = "​";

/**
 * Satori breaks Korean and Japanese inside words and has no `auto-phrase`: Korean wraps at the
 * spaces between its words, and Japanese at the breaks `getOpenGraphText` puts between them.
 */
export function getOpenGraphWordBreak(language: string): "keep-all" | "normal" {
  const locale = getContentLocale(language);
  return locale === "ko" || locale === "ja" ? "keep-all" : "normal";
}

/** Japanese marks its words with a break before each, so punctuation stays with the word before it. */
export function getOpenGraphText({ language, text }: { language: string; text: string }): string {
  if (getContentLocale(language) !== "ja") {
    return text;
  }

  const words = new Intl.Segmenter("ja", { granularity: "word" }).segment(text);

  return Array.from(words, ({ index, isWordLike, segment }) =>
    isWordLike && index > 0 ? `${BREAK}${segment}` : segment,
  ).join("");
}
