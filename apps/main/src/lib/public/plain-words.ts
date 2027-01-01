import { type RichInlineSegment } from "@zoonk/learn/rich-text/rich-inline-segments";
import { parseRichInline } from "@zoonk/learn/rich-text/rich-text-parser";

/** A lesson's marks go, except around its formulas: crawlers and assistants know LaTeX. */
export function joinSegments(segments: readonly RichInlineSegment[]): string {
  return segments
    .map(({ kind, text }) => (kind === "math" || kind === "displayMath" ? `$${text}$` : text))
    .join("");
}

export function toWords(text: string): string {
  return joinSegments(parseRichInline(text));
}
