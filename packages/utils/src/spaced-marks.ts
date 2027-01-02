/** "»" right before a word opens a German quote, and a mark right before one is code (" ?q", " !important"). */
const BEFORE_MARK = /[ \t]+(?=[:;?!»]+(?![\p{L}\p{N}:;?!»]))/u;

/** "«" right after a word closes a German quote. */
const AFTER_OPENING_QUOTE = /(?<=(?<![\p{L}\p{N}.,!?…])«)[ \t]+/u;

export const SPACED_MARK_GAP = new RegExp(
  `${BEFORE_MARK.source}|${AFTER_OPENING_QUOTE.source}`,
  "gu",
);

const UNSPACED_LETTER = String.raw`[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]`;
const HAS_SPACES = /\S\s+\S/u;
const MAX_WORD_LENGTH = 12;

/** Longer than a word, it's a clause nobody spaced, which has to wrap inside. */
const SHORT_RUN = new RegExp(
  `(?<!${UNSPACED_LETTER})${UNSPACED_LETTER}{2,${MAX_WORD_LENGTH}}(?!${UNSPACED_LETTER})`,
  "gu",
);

const INSIDE_WORD = new RegExp(`(?<=${UNSPACED_LETTER})(?=${UNSPACED_LETTER})`, "gu");
const WORD_JOINER = "\u2060";

/**
 * A beginner's Japanese or Chinese line has spaces between its words, and so has text that quotes a
 * word of theirs ("こんにちは (konnichiwa)"). A line still breaks inside those words, since both
 * languages allow it anywhere.
 */
function keepWordsWhole(text: string): string {
  return HAS_SPACES.test(text)
    ? text.replaceAll(SHORT_RUN, (word) => word.replaceAll(INSIDE_WORD, WORD_JOINER))
    : text;
}

/**
 * French writes a space before ":", ";", "?", "!" and "»" and after "«", and a plain one lets the
 * mark start a line alone. This keeps the spaces a text already has on the mark's line and adds
 * none, since France, Canada and Switzerland don't space the same marks. Japanese or Chinese words set
 * apart by spaces stay whole too.
 */
export function keepSpacedMarks(text: string): string {
  return keepWordsWhole(text.replaceAll(SPACED_MARK_GAP, "\u00A0"));
}

/**
 * A dash between two parts of a name opens the line of the second when they wrap, never closes the
 * first's. A line may still break between a hyphen and a no-break space, so a word joiner holds them.
 */
export function keepDashes(name: string): string {
  return name.replaceAll(/ (?<dash>[-–—]) /gu, ` $<dash>${WORD_JOINER}\u00A0`);
}

const MARK_AT_START = /^[\u00A0\u202F]?[\p{Pe}\p{Pf}.,:;?!…%،؛؟۔]+(?![\p{L}\p{N}])/u;

/**
 * The closing marks a text starts with, and what follows them. CSS lets a line break beside an
 * inline box, such as a formula or a blank to fill, even with no space between, so a mark after one
 * has to join the box.
 */
export function splitMarkAtStart(text: string): { mark: string; rest: string } {
  const mark = MARK_AT_START.exec(text)?.[0] ?? "";
  return { mark, rest: text.slice(mark.length) };
}
