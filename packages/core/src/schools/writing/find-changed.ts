import { type Span } from "./writing-points";

const toPlain = (words: string) => words.replaceAll(/\s+/gu, " ").trim();

/** The sentences of a text, or the lines of a poem, that the version before it didn't have as they are now. */
export function findChanged({
  before,
  language,
  text,
}: {
  before: string;
  language: string;
  text: string;
}): Span[] {
  const sentences = new Intl.Segmenter(language, { granularity: "sentence" });
  const had = new Set(Array.from(sentences.segment(before), ({ segment }) => toPlain(segment)));

  return [...sentences.segment(text)].flatMap(({ index, segment }) => {
    const start = index + (segment.length - segment.trimStart().length);
    const words = segment.trim();
    return words && !had.has(toPlain(words)) ? [{ end: start + words.length, start }] : [];
  });
}
