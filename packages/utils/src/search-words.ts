import { normalizeString } from "./string";

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** "C++" and "C#" are one word each, and neither is "C". */
function joinSymbols(text: string): string {
  return text.replaceAll(/(?<=[\p{L}\p{N}])[#+]+(?![\p{L}\p{N}])/gu, (symbols) =>
    symbols.replaceAll("+", "plus").replaceAll("#", "sharp"),
  );
}

/** The words of a text as a search compares them, in order. */
export function toSearchWords(text: string): string[] {
  return [...wordSegmenter.segment(joinSymbols(normalizeString(text)))]
    .filter(({ isWordLike }) => isWordLike)
    .map(({ segment }) => segment);
}
