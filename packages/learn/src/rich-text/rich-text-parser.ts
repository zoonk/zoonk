import { type CodeFence, findCodeFences, readCodeFence } from "@zoonk/utils/code-fence";
import { parseInlineMarkup } from "@zoonk/utils/inline-markup";
import { type MarkdownTableAlign, readMarkdownTable } from "@zoonk/utils/markdown-table";
import { findMath } from "@zoonk/utils/math-spans";
import { type RichInlineSegment } from "./rich-inline-segments";

/**
 * Emphasis, short lists, GFM tables, fenced code blocks, inline code and `$...$` math only, so
 * generated headings or links can never change the player's layout. A code block keeps its code
 * exactly as written. A numbered list starts at its first item's number, as in CommonMark, so
 * steps split by a code block or an example's frame number on; `start` is null for bullets.
 */
export type RichBlock =
  | (Pick<CodeFence, "code" | "language" | "marked" | "title"> & { kind: "code" })
  | { items: RichInlineSegment[][]; kind: "list"; start: number | null }
  | { kind: "paragraph"; lines: RichInlineSegment[][] }
  | {
      align: MarkdownTableAlign[];
      header: RichInlineSegment[][];
      kind: "table";
      rows: RichInlineSegment[][][];
    };

const UNORDERED_ITEM = /^\s*[-*•]\s+(?<text>.+)$/u;
const SPACE_BEFORE_PUNCTUATION = /^[ \t]+(?=[.,])/u;
const ORDERED_ITEM = /^\s*(?<number>\d{1,3})[.)]\s+(?<text>.+)$/u;

function parseMarkup(text: string): RichInlineSegment[] {
  return parseInlineMarkup(text).map((segment, index, segments) => {
    if (segment.kind !== "text") {
      return segment;
    }

    const words = segment.text.replaceAll(String.raw`\$`, "$");

    return {
      ...segment,
      text:
        segments[index - 1]?.kind === "code" ? words.replace(SPACE_BEFORE_PUNCTUATION, "") : words,
    };
  });
}

/**
 * Math first, so emphasis markers never touch LaTeX, then inline code; `findMath` already skips a
 * `$` inside code, so code's punctuation stays literal.
 */
export function parseRichInline(text: string): RichInlineSegment[] {
  const math = findMath(text);

  if (!math) {
    return parseMarkup(text);
  }

  return [
    ...parseMarkup(text.slice(0, math.start)),
    { kind: math.display ? "displayMath" : "math", text: math.content },
    ...parseRichInline(text.slice(math.end)),
  ];
}

function toInlineCode(code: string): RichInlineSegment {
  const text = code
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");

  return { kind: "code", text };
}

const SPACE: RichInlineSegment = { kind: "text", text: " " };

/**
 * Text drawn on one line, such as a heading or an answer quoted in a sentence: `parseProse` reads
 * its words, and a code block in it reads as one run of inline code.
 */
export function parseRichLine({
  parseProse,
  text,
}: {
  parseProse: (prose: string) => RichInlineSegment[];
  text: string;
}): RichInlineSegment[] {
  const lines = text.split(/\r?\n/u);
  const fences = findCodeFences(lines);

  if (fences.length === 0) {
    return parseProse(text);
  }

  const read = fences.reduce<{ from: number; pieces: RichInlineSegment[][] }>(
    ({ from, pieces }, fence) => ({
      from: fence.end,
      pieces: [
        ...pieces,
        parseProse(lines.slice(from, fence.start).join("\n")),
        [toInlineCode(fence.code)],
      ],
    }),
    { from: 0, pieces: [] },
  );

  return [...read.pieces, parseProse(lines.slice(read.from).join("\n"))]
    .filter((piece) => piece.some((segment) => segment.text.trim()))
    .flatMap((piece, index) => (index === 0 ? piece : [SPACE, ...piece]));
}

type LineKind =
  | { kind: "blank" }
  | { kind: "item"; number: number | null; text: string }
  | { kind: "text"; text: string };

function classifyLine(line: string): LineKind {
  const unordered = UNORDERED_ITEM.exec(line)?.groups?.text;
  const ordered = ORDERED_ITEM.exec(line)?.groups;

  if (unordered) {
    return { kind: "item", number: null, text: unordered };
  }

  if (ordered?.text) {
    return { kind: "item", number: Number(ordered.number), text: ordered.text };
  }

  return line.trim() ? { kind: "text", text: line.trim() } : { kind: "blank" };
}

function appendLine(
  blocks: RichBlock[],
  line: LineKind,
  previous: LineKind | undefined,
): RichBlock[] {
  const last = blocks.at(-1);
  const head = blocks.slice(0, -1);

  if (line.kind === "blank") {
    return blocks;
  }

  const inline = parseRichInline(line.text);

  if (line.kind === "item") {
    const continues =
      last?.kind === "list" &&
      previous?.kind === "item" &&
      (last.start === null) === (line.number === null);

    return continues
      ? [...head, { ...last, items: [...last.items, inline] }]
      : [...blocks, { items: [inline], kind: "list", start: line.number }];
  }

  return last?.kind === "paragraph" && previous?.kind === "text"
    ? [...head, { ...last, lines: [...last.lines, inline] }]
    : [...blocks, { kind: "paragraph", lines: [inline] }];
}

function parseTextLines(lines: readonly string[]): RichBlock[] {
  const classified = lines.map((line) => classifyLine(line));

  return classified.reduce<RichBlock[]>(
    (blocks, line, index) => appendLine(blocks, line, classified[index - 1]),
    [],
  );
}

/** A code block or a table that starts on this line, with the line after it. */
export function readBlockAt(
  lines: readonly string[],
  index: number,
): { block: Extract<RichBlock, { kind: "code" | "table" }>; end: number } | null {
  const fence = readCodeFence(lines, index);

  if (fence) {
    const { closed: _closed, end, ...block } = fence;
    return { block: { ...block, kind: "code" }, end };
  }

  const read = readMarkdownTable(lines, index);

  if (!read) {
    return null;
  }

  const { align, header, rows } = read.table;

  return {
    block: {
      align,
      header: header.map((cell) => parseRichInline(cell)),
      kind: "table",
      rows: rows.map((row) => row.map((cell) => parseRichInline(cell))),
    },
    end: read.end,
  };
}

function readBlocks(lines: readonly string[], from: number): RichBlock[] {
  const index = lines.findIndex(
    (_, position) => position >= from && readBlockAt(lines, position) !== null,
  );

  const next = index === -1 ? null : readBlockAt(lines, index);

  if (!next) {
    return parseTextLines(lines.slice(from));
  }

  return [...parseTextLines(lines.slice(from, index)), next.block, ...readBlocks(lines, next.end)];
}

export function parseRichBlocks(text: string): RichBlock[] {
  return readBlocks(text.split(/\r?\n/u), 0);
}

/** The line after the code and tables that start on this one, one right after the other. */
function findFiguresEnd(lines: readonly string[], index: number): number {
  const next = lines.findIndex((line, at) => at >= index && line.trim() !== "");
  const read = next === -1 ? null : readBlockAt(lines, next);
  return read ? findFiguresEnd(lines, read.end) : index;
}

/** As many lines of code as stand under large words on a phone, and how much of one fits there. */
const BRIEF = { characters: 40, lines: 6 };

/** A prompt or a command, and never a table or a file someone reads through. */
function isBrief(blocks: readonly RichBlock[]): boolean {
  const lines = blocks.flatMap((block) => (block.kind === "code" ? block.code.split("\n") : []));

  const shown = lines.reduce(
    (sum, { length }) => sum + Math.max(1, Math.ceil(length / BRIEF.characters)),
    0,
  );

  return blocks.every(({ kind }) => kind === "code") && shown <= BRIEF.lines;
}

export type WordsAndFigures = {
  after: string;
  figures: string;
  /** Little enough to stand under its words, where more stands beside them on a wide screen. */
  isBrief: boolean;
  words: string;
};

/**
 * A text with one run of code and tables, as what they are and the words before and after them. Null
 * for any other text.
 */
export function splitAtFigures(text: string): WordsAndFigures | null {
  const lines = text.split(/\r?\n/u);
  const start = lines.findIndex((_, index) => readBlockAt(lines, index) !== null);

  if (start === -1) {
    return null;
  }

  const end = findFiguresEnd(lines, start);
  const words = lines.slice(0, start).join("\n").trim();
  const figures = lines.slice(start, end).join("\n");
  const after = lines.slice(end).join("\n").trim();

  const isSplitAgain = parseRichBlocks(after).some(
    ({ kind }) => kind === "code" || kind === "table",
  );

  return words && !isSplitAgain
    ? { after, figures, isBrief: isBrief(parseRichBlocks(figures)), words }
    : null;
}

function toShownText(segments: readonly RichInlineSegment[]): string {
  return segments.map((segment) => segment.text).join("");
}

export function isProse(segment: RichInlineSegment): boolean {
  return segment.kind === "text" || segment.kind === "bold" || segment.kind === "italic";
}

function markSegment({
  end,
  segment,
  start,
}: {
  end: number;
  segment: RichInlineSegment;
  start: number;
}): RichInlineSegment[] {
  const from = Math.max(0, start);
  const to = Math.min(segment.text.length, end);

  if (from >= to) {
    return [segment];
  }

  if (!isProse(segment)) {
    return [{ ...segment, marked: true }];
  }

  return [
    { ...segment, text: segment.text.slice(0, from) },
    { ...segment, marked: true, text: segment.text.slice(from, to) },
    { ...segment, text: segment.text.slice(to) },
  ].filter((piece) => piece.text.length > 0);
}

function markRange({
  end,
  segments,
  start,
}: {
  end: number;
  segments: readonly RichInlineSegment[];
  start: number;
}): RichInlineSegment[] {
  const offsets = segments.map((_, index) => toShownText(segments.slice(0, index)).length);

  return segments.flatMap((segment, index) => {
    const offset = offsets[index] ?? 0;
    return markSegment({ end: end - offset, segment, start: start - offset });
  });
}

function markLine(segments: RichInlineSegment[], quote: string): RichInlineSegment[] | null {
  const start = toShownText(segments).indexOf(quote);
  return start === -1 ? null : markRange({ end: start + quote.length, segments, start });
}

function markLines(
  lines: RichInlineSegment[][],
  quote: string,
): { done: boolean; lines: RichInlineSegment[][] } {
  const marked = lines.map((line) => markLine(line, quote));
  const index = marked.findIndex((line) => line !== null);

  return index === -1
    ? { done: false, lines }
    : { done: true, lines: lines.map((line, at) => (at === index ? (marked[at] ?? line) : line)) };
}

function markBlock(block: RichBlock, quote: string): { block: RichBlock; done: boolean } {
  switch (block.kind) {
    case "paragraph": {
      const { done, lines } = markLines(block.lines, quote);
      return { block: { ...block, lines }, done };
    }
    case "list": {
      const { done, lines } = markLines(block.items, quote);
      return { block: { ...block, items: lines }, done };
    }
    case "code":
    case "table":
      return { block, done: false };
    default:
      throw new Error("Unknown rich text block.");
  }
}

function toShownQuote(quote: string): string {
  const line = classifyLine(quote.trim());
  return line.kind === "blank" ? "" : toShownText(parseRichInline(line.text));
}

export function markRichInline(segments: RichInlineSegment[], quote: string): RichInlineSegment[] {
  const shown = toShownQuote(quote);
  return (shown && markLine(segments, shown)) || segments;
}

export function markRichBlocks(blocks: RichBlock[], quote: string): RichBlock[] {
  const shown = toShownQuote(quote);

  if (!shown) {
    return blocks;
  }

  const marked = blocks.map((block) => markBlock(block, shown));
  const index = marked.findIndex((entry) => entry.done);

  return blocks.map((block, at) => (at === index ? (marked[at]?.block ?? block) : block));
}
