import { readCodeFence } from "@zoonk/utils/code-fence";
import { isMarkdownTableStart } from "@zoonk/utils/markdown-table";
import { type RichInlineSegment } from "../../rich-text/rich-inline-segments";
import {
  type RichBlock,
  isProse,
  parseRichInline,
  parseRichLine,
  readBlockAt,
} from "../../rich-text/rich-text-parser";

/**
 * Paragraphs, GFM pipe tables, fenced code blocks and lesson inline text (code, bold, italics and
 * `$…$` math), as item writers are told; anything else stays text. A code block keeps its code
 * exactly as written.
 */
export type ItemTextBlock = Exclude<RichBlock, { kind: "list" }>;

const LINE_BREAKS = /\s*\r?\n\s*/gu;

function toLines(segments: readonly RichInlineSegment[]): RichInlineSegment[][] {
  const lines: RichInlineSegment[][] = [[]];

  for (const segment of segments) {
    const parts = isProse(segment) ? segment.text.split("\n") : [segment.text];

    for (const [index, text] of parts.entries()) {
      if (index > 0) {
        lines.push([]);
      }

      if (text) {
        lines.at(-1)?.push({ ...segment, text });
      }
    }
  }

  return lines;
}

function isBlank(line: string | undefined): boolean {
  return line === undefined || line.trim() === "";
}

function findParagraphEnd(lines: readonly string[], index: number): number {
  return isBlank(lines[index]) ||
    isMarkdownTableStart(lines, index) ||
    readCodeFence(lines, index) !== null
    ? index
    : findParagraphEnd(lines, index + 1);
}

function readBlocks(lines: readonly string[], index: number): ItemTextBlock[] {
  if (index >= lines.length) {
    return [];
  }

  if (isBlank(lines[index])) {
    return readBlocks(lines, index + 1);
  }

  const read = readBlockAt(lines, index);

  if (read) {
    return [read.block, ...readBlocks(lines, read.end)];
  }

  const end = findParagraphEnd(lines, index + 1);

  const text = lines
    .slice(index, end)
    .map((line) => line.trim())
    .join("\n");

  const paragraph = toLines(parseRichInline(text));

  return [{ kind: "paragraph", lines: paragraph }, ...readBlocks(lines, end)];
}

export function parseItemText(text: string): ItemTextBlock[] {
  return readBlocks(text.split(/\r?\n/u), 0);
}

export function parseItemLine(text: string): RichInlineSegment[] {
  return parseRichLine({
    parseProse: (prose) => parseRichInline(prose.trim().replaceAll(LINE_BREAKS, " ")),
    text,
  });
}
