import { editProse, findCodeFences } from "./code-fence";
import { parseInlineMarkupRanges } from "./inline-markup";
import { CELL_PIPE } from "./markdown-table";

const NONE_CELL_DASH = new RegExp(
  String.raw`(?<=${CELL_PIPE.source}[ \t]*)—(?=[ \t]*${CELL_PIPE.source})`,
  "gu",
);

function replaceProseEmDashes(text: string): string {
  return text
    .replaceAll(NONE_CELL_DASH, "–")
    .replaceAll(/^[ \t]*—[ \t]*/gmu, "")
    .replaceAll(/[ \t]*—[ \t]*(?=[,.;:!?)]|$)/gmu, "")
    .replaceAll(/[ \t]*—[ \t]*/gu, ", ");
}

/**
 * The app never shows em dashes in prose: one that opens a line or closes a clause before
 * punctuation goes, any other becomes a comma. A table cell that holds only a dash keeps an en dash
 * as its mark. En dashes stay: they join ranges ("B1–B2"). Code keeps every character as written.
 */
export function replaceEmDashes(text: string): string {
  return text.includes("—") ? editProse(text, replaceProseEmDashes) : text;
}

const OPEN_DASH_TAIL = /[ \t—]*$/u;

/** A last line that more backticks or tildes could still turn into a code block's opening fence. */
const OPENING_FENCE_SO_FAR = /^ {0,3}(?:`{0,2}|~{1,2})$/u;

/**
 * Where code may still be starting at the end of a text being written: a last line that may open a
 * code block, or an inline code mark nothing has closed yet.
 */
function findOpeningCode(text: string): number | null {
  const lines = text.split("\n");
  const line = lines.at(-1) ?? "";
  const lineStart = text.length - line.length;
  const block = findCodeFences(lines).at(-1);

  if (block && !block.closed) {
    return block.start === lines.length - 1 ? lineStart : null;
  }

  if (OPENING_FENCE_SO_FAR.test(line)) {
    return lineStart;
  }

  const spans = parseInlineMarkupRanges(line).filter((range) => range.kind === "code");
  const mark = line.indexOf("`", spans.at(-1)?.end ?? 0);

  return mark === -1 ? null : lineStart + mark;
}

/**
 * What later pieces can't change once dashes are replaced: a dash and the spaces around it wait for
 * what follows, and a dash in code that may still be opening waits until it's known to be code.
 */
function settledLength(text: string): number {
  const openingCode = findOpeningCode(text);
  const dash = openingCode === null ? -1 : text.indexOf("—", openingCode);
  const settled = dash === -1 ? text : text.slice(0, dash);

  return settled.length - (OPEN_DASH_TAIL.exec(settled)?.[0].length ?? 0);
}

/**
 * `push` returns what's settled of the text so far, holding back only what a later piece could
 * still change. Joined, the returned pieces read as `replaceEmDashes` reads the whole text.
 */
export function createEmDashReplacer(): { end: () => string; push: (piece: string) => string } {
  let text = "";
  let sentLength = 0;

  const send = (settled: string) => {
    const replaced = replaceEmDashes(settled);
    const piece = replaced.slice(sentLength);
    sentLength = replaced.length;
    return piece;
  };

  return {
    end: () => send(text),
    push: (piece) => {
      text += piece;
      return send(text.slice(0, settledLength(text)));
    },
  };
}
