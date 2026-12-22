import { getContentLocale } from "@zoonk/utils/locale";

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const KOREAN = /\p{Script=Hangul}/u;
const OTHER_THAN_LATIN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}]/u;

function isInScript({ language, line }: { language: string; line: string }): boolean {
  const locale = getContentLocale(language);

  if (locale === "ja") {
    return JAPANESE.test(line);
  }

  return locale === "ko" ? KOREAN.test(line) : !OTHER_THAN_LATIN.test(line);
}

/** Lines left in the letters of the site's own language, which the page's readers may not read. */
export function countLinesInAnotherScript({
  language,
  lines,
}: {
  language: string;
  lines: readonly string[];
}): number {
  return lines.filter((line) => line !== "" && !isInScript({ language, line })).length;
}
