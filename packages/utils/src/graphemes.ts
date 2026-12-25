const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Letters as a reader sees them, so an accented letter or emoji counts as one. */
export function toGraphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}
