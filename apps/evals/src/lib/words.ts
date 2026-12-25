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
 * A term that ends in "*" also matches the words it starts: "guarante*" finds "guaranteed".
 */
export function usesAny(text: string | null, terms: readonly string[]): boolean {
  const normalized = normalizeString(text ?? "");

  return terms.some((term) => {
    const start = normalizeString(term.replace(/\*$/u, ""));
    const before = STARTS_AS_WORD.test(start) ? `(?<!${WORD_CHARACTER})` : "";
    const after = ENDS_AS_WORD.test(start) && !term.endsWith("*") ? `(?!${WORD_CHARACTER})` : "";

    return new RegExp(`${before}${RegExp.escape(start)}${after}`, "v").test(normalized);
  });
}
