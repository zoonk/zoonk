import { normalizeString } from "@zoonk/utils/string";

export function toWords(text: string): string[] {
  return normalizeString(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Matches parts of words too: "analy" finds "analysis". */
export function includesAny(text: string | null, terms: readonly string[]): boolean {
  const normalized = normalizeString(text ?? "");
  return terms.some((term) => normalized.includes(normalizeString(term)));
}

/** Scripts written with no space between words, or with particles joined to them, as in Korean. */
const JOINED = String.raw`\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}`;
const WORD_CHARACTER = String.raw`[[\p{L}\p{N}]--[${JOINED}]]`;
const STARTS_AS_WORD = new RegExp(`^${WORD_CHARACTER}`, "v");
const ENDS_AS_WORD = new RegExp(`${WORD_CHARACTER}$`, "v");

/**
 * Matches whole words only, so "rent" isn't in "different", in any case and with or without accents.
 * A "*" lets a word go on: "guarante*" finds "guaranteed", and "*miete" finds German "Ladenmiete".
 */
export function usesAny(text: string | null, terms: readonly string[]): boolean {
  const normalized = normalizeString(text ?? "");

  return terms.some((term) => {
    const words = normalizeString(term.replaceAll(/^\*|\*$/gu, ""));
    const opens = STARTS_AS_WORD.test(words) && !term.startsWith("*");
    const closes = ENDS_AS_WORD.test(words) && !term.endsWith("*");
    const before = opens ? `(?<!${WORD_CHARACTER})` : "";
    const after = closes ? `(?!${WORD_CHARACTER})` : "";

    return new RegExp(`${before}${RegExp.escape(words)}${after}`, "v").test(normalized);
  });
}
