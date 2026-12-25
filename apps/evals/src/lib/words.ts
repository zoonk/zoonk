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
