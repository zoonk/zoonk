import { parseInlineMarkupRanges } from "./inline-markup";
import { findMathSpans } from "./math-spans";

/** Some of a lesson's text, without the `**` that make it bold. */
export type BoldPart = { isBold: boolean; text: string };

const MARK = "**";

function join(parts: readonly BoldPart[]): BoldPart[] {
  const joined: BoldPart[] = [];

  for (const { isBold, text } of parts) {
    const last = joined.at(-1);

    if (last?.isBold === isBold) {
      last.text += text;
    } else if (text !== "") {
      joined.push({ isBold, text });
    }
  }

  return joined;
}

/** Bold as the player reads it. Everything else, code and italics included, stays as it's written. */
function splitProse(text: string): BoldPart[] {
  return parseInlineMarkupRanges(text).map(({ end, kind, start, text: words }) =>
    kind === "bold" && words.trim() === words
      ? { isBold: true, text: words }
      : { isBold: false, text: text.slice(start, end) },
  );
}

function splitLine(line: string): BoldPart[] {
  const math = findMathSpans(line);
  const ends = [0, ...math.map((span) => span.end)];

  return [
    ...math.flatMap((span, index) => [
      ...splitProse(line.slice(ends[index], span.start)),
      { isBold: false, text: line.slice(span.start, span.end) },
    ]),
    ...splitProse(line.slice(ends.at(-1))),
  ];
}

export function toBoldParts(text: string): BoldPart[] {
  return join(
    text
      .split("\n")
      .flatMap((line, index) => [
        { isBold: false, text: index === 0 ? "" : "\n" },
        ...splitLine(line),
      ]),
  );
}

/** Bold never holds a line break or starts or ends with a space, or the player shows its marks. */
function mark(text: string): string {
  return text.replaceAll(/\S(?:[^\n]*\S)?/gu, (words) => `${MARK}${words}${MARK}`);
}

export function fromBoldParts(parts: readonly BoldPart[]): string {
  return join(parts)
    .map(({ isBold, text }) => (isBold ? mark(text) : text))
    .join("");
}

/** The words alone, for where a text can't be bold. */
export function withoutBold(text: string): string {
  return toBoldParts(text)
    .map((part) => part.text)
    .join("");
}

type Range = { end: number; start: number };

function slice(parts: readonly BoldPart[], { end, start }: Range): BoldPart[] {
  return parts.map((part, index) => {
    const from = parts.slice(0, index).reduce((sum, { text }) => sum + text.length, 0);
    return { ...part, text: part.text.slice(Math.max(0, start - from), Math.max(0, end - from)) };
  });
}

export function isRangeBold(parts: readonly BoldPart[], { end, start }: Range): boolean {
  const range = start === end ? { end, start: Math.max(0, start - 1) } : { end, start };
  const words = slice(parts, range).filter((part) => part.text.trim() !== "");
  return words.length > 0 && words.every((part) => part.isBold);
}

/** With nothing selected it's the word the caret is in, or all of the bold it's in. */
function widen(parts: readonly BoldPart[], { end, start }: Range): Range {
  if (start !== end) {
    return { end, start };
  }

  const isBold = isRangeBold(parts, { end, start });
  const text = parts.map((part) => part.text).join("");

  const belongs = (index: number) =>
    isBold
      ? isRangeBold(parts, { end: index + 1, start: index }) || text[index] === " "
      : /[\p{L}\p{M}\p{N}'’-]/u.test(text[index] ?? "");

  const isInside = (index: number) => index >= 0 && index < text.length && belongs(index);
  const range = { end, start };

  while (isInside(range.start - 1)) {
    range.start -= 1;
  }

  while (isInside(range.end)) {
    range.end += 1;
  }

  return range;
}

export function setBold(
  parts: readonly BoldPart[],
  { isBold, ...range }: Range & { isBold: boolean },
): BoldPart[] {
  return join([
    ...slice(parts, { end: range.start, start: 0 }),
    ...slice(parts, range).map((part) => ({ ...part, isBold })),
    ...slice(parts, { end: Number.POSITIVE_INFINITY, start: range.end }),
  ]);
}

/** Makes a stretch of the text bold, or plain when all of it is bold already. */
export function toggleBold(parts: readonly BoldPart[], picked: Range): BoldPart[] {
  const range = widen(parts, picked);
  return setBold(parts, { ...range, isBold: !isRangeBold(parts, range) });
}
