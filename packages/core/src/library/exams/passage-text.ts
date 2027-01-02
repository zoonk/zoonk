export const WORD_PATTERN = /[\p{L}\p{N}]+/gu;

/** Normalized text that keeps the page's line breaks, a table row or a list item per line. */
function normalizeLines(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("­", "")
    .replaceAll(/[‘’´`]/gu, "'")
    .replaceAll(/[“”«»]/gu, '"')
    .replaceAll(/[‐‑‒–—]/gu, "-")
    .replaceAll(/-\s*\n\s*/gu, "")
    .replaceAll(/[^\S\n]+/gu, " ")
    .replaceAll(/\s*\n\s*/gu, "\n")
    .trim();
}

export function normalizeText(text: string): string {
  return normalizeLines(text).replaceAll("\n", " ");
}

export function toWords(text: string): string[] {
  return text.match(WORD_PATTERN) ?? [];
}

/** A PDF's text layer can keep a space where a cell wrapped after a hyphen ("Problem- Solving"). */
export function joinHyphenatedWords(text: string): string {
  return normalizeLines(text).replaceAll(/(?<=\p{L})- ?(?=\p{L})/gu, "");
}
