/** The width of the widest word in these texts, drawn in a CSS `font`: what a line can't wrap. */
export function widestWord(texts: readonly string[], font: string): number {
  const context = document.createElement("canvas").getContext("2d");

  if (!context) {
    return 0;
  }

  context.font = font;
  const words = texts.flatMap((text) => text.split(/\s+/u));
  return Math.max(0, ...words.map((word) => context.measureText(word).width));
}
