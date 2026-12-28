import { cssNumber, toRadians } from "./css";

/** What words look like and where the browser broke them. Runs in the page. */
const LEAST_LINE_STEP = 4;
const USUAL_LINE_HEIGHT = 1.25;

const ruler = document.createElement("canvas").getContext("2d");

export function fontMetrics(style: CSSStyleDeclaration, text = "Mg"): TextMetrics | null {
  if (!ruler) {
    return null;
  }

  ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return ruler.measureText(text);
}

export function fontOf(style: CSSStyleDeclaration): "mono" | "serif" | undefined {
  const [first = ""] = style.fontFamily.split(",");

  if (/mono/iu.test(first)) {
    return "mono";
  }

  return /serif|georgia/iu.test(first) && !/sans/iu.test(first) ? "serif" : undefined;
}

export function lineHeightOf(style: CSSStyleDeclaration): number {
  return cssNumber(style.lineHeight) || cssNumber(style.fontSize) * USUAL_LINE_HEIGHT;
}

export function isUnderlined(style: CSSStyleDeclaration): true | undefined {
  return /underline/u.test(style.textDecorationLine) || undefined;
}

export function withSingleSpaces(text: string): string {
  return text.replaceAll(/\s+/gu, " ");
}

export function textNodesIn(element: Element): Text[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];

  while (walker.nextNode()) {
    if (walker.currentNode instanceof Text) {
      nodes.push(walker.currentNode);
    }
  }

  return nodes;
}

export type Line = { left: number; middle: number; right: number; text: string; top: number };

function letterAt(node: Text, index: number): Pick<Line, "text"> & { rect: DOMRect | undefined } {
  const range = document.createRange();
  range.setStart(node, index);
  range.setEnd(node, index + 1);
  return { rect: [...range.getClientRects()].at(-1), text: node.data.charAt(index) };
}

/**
 * A line at a time, as the browser broke it. Turned words are one line when they'd be one without
 * the turn: each letter of a tilted stamp sits a little lower than the last.
 */
export function brokenLines(node: Text, parent: Element, turn: number): Line[] {
  const around = parent.getBoundingClientRect();
  const back = toRadians(-turn);
  const lines: Line[] = [];

  for (let index = 0; index < node.data.length; index += 1) {
    const { rect, text } = letterAt(node, index);
    const isSpace = /\s/u.test(text);

    if (rect && (rect.width > 0 || !isSpace)) {
      const middle =
        (rect.left + rect.width / 2 - around.left - around.width / 2) * Math.sin(back) +
        (rect.top + rect.height / 2 - around.top - around.height / 2) * Math.cos(back);

      // The space beside a word of another color isn't part of either, or they'd be drawn too close.
      const [left, right] = isSpace ? [Infinity, -Infinity] : [rect.left, rect.right];
      const line = lines.at(-1);

      if (line && Math.abs(line.middle - middle) < LEAST_LINE_STEP) {
        line.text += text;
        line.left = Math.min(line.left, left);
        line.right = Math.max(line.right, right);
      } else {
        lines.push({ left, middle, right, text, top: rect.top });
      }
    }
  }

  return lines;
}

/** Japanese and Chinese break anywhere, since they put no space between words. */
function isUnspaced(text: string): boolean {
  return /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(text);
}

export function breaksInsideWord(lines: readonly Line[]): boolean {
  return lines.some(
    ({ text }, index) =>
      /\p{L}$/u.test(lines[index - 1]?.text ?? "") && /^\p{L}/u.test(text) && !isUnspaced(text),
  );
}
