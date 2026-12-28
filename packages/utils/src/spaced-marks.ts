/** "»" right before a word opens a German quote, and a mark right before one is code (" ?q", " !important"). */
const BEFORE_MARK = /[ \t]+(?=[:;?!»]+(?![\p{L}\p{N}:;?!»]))/u;

/** "«" right after a word closes a German quote. */
const AFTER_OPENING_QUOTE = /(?<=(?<![\p{L}\p{N}.,!?…])«)[ \t]+/u;

export const SPACED_MARK_GAP = new RegExp(
  `${BEFORE_MARK.source}|${AFTER_OPENING_QUOTE.source}`,
  "gu",
);

/**
 * French writes a space before ":", ";", "?", "!" and "»" and after "«", and a plain one lets the
 * mark start a line alone. This keeps the spaces a text already has on the mark's line and adds
 * none, since France, Canada and Switzerland don't space the same marks.
 */
export function keepSpacedMarks(text: string): string {
  return text.replaceAll(SPACED_MARK_GAP, "\u00A0");
}

const MARK_AT_START = /^[\u00A0\u202F]?[\p{Pe}\p{Pf}.,:;?!…%]+(?![\p{L}\p{N}])/u;

/**
 * The closing marks a text starts with, and what follows them. CSS lets a line break beside an
 * inline box, such as a formula or a blank to fill, even with no space between, so a mark after one
 * has to join the box.
 */
export function splitMarkAtStart(text: string): { mark: string; rest: string } {
  const mark = MARK_AT_START.exec(text)?.[0] ?? "";
  return { mark, rest: text.slice(mark.length) };
}
