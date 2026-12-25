import { NO_SPACE_SCRIPT } from "./string";

const HANGUL = String.raw`\p{Script=Hangul}`;
const HAN = String.raw`\p{Script=Han}`;
const KATAKANA = String.raw`\p{Script=Katakana}ー`;
const UNSPACED = String.raw`${HAN}${KATAKANA}${HANGUL}\p{Script=Hiragana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}`;

/** What Korean attaches to a word: "눈은" and "눈입니다" say 눈 (eye), and "눈물" (tear) doesn't. */
const KOREAN_ENDING =
  "은|는|이|가|을|를|에|의|도|로|와|과|만|라|예요|입니|으로|부터|까지|처럼|보다";

function has(text: string, script: string): boolean {
  return new RegExp(`[${script}]`, "u").test(text);
}

/** What may not touch `edge`, the phrase's first or last character, for the phrase to be a word there. */
function toForbiddenNeighbor(phrase: string, edge: string): string | null {
  if (has(edge, KATAKANA)) {
    return `[${KATAKANA}]`;
  }

  if (has(edge, HAN)) {
    return phrase.length === 1 ? `[${HAN}]` : null;
  }

  return has(edge, UNSPACED) ? null : String.raw`[^\s${UNSPACED}]`;
}

function toKoreanPattern(phrase: string): string {
  const ending = phrase.length === 1 ? `(?=[^${HANGUL}]|$|${KOREAN_ENDING})` : "";
  return `(?<![${HANGUL}])${RegExp.escape(phrase)}${ending}`;
}

function toPattern(phrase: string): string {
  if (has(phrase, HANGUL)) {
    return toKoreanPattern(phrase);
  }

  const before = toForbiddenNeighbor(phrase, phrase.at(0) ?? "");
  const after = toForbiddenNeighbor(phrase, phrase.at(-1) ?? "");
  return `${before ? `(?<!${before})` : ""}${RegExp.escape(phrase)}${after ? `(?!${after})` : ""}`;
}

/**
 * Whether `text` says `phrase` as words of its own: "Brazil" but not "Brazilian", 月 but not 月曜日.
 * Both come already normalized, with one space between words, which Japanese, Chinese and Thai don't
 * write and Korean writes only before a word.
 */
export function saysPhrase({ phrase, text }: { phrase: string; text: string }): boolean {
  if (!phrase) {
    return false;
  }

  return NO_SPACE_SCRIPT.test(phrase)
    ? new RegExp(toPattern(phrase.replaceAll(" ", "")), "u").test(text.replaceAll(" ", ""))
    : new RegExp(toPattern(phrase), "u").test(text);
}
