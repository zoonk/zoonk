import { colorOf, cssNumber, rounded } from "./css";
import { type Sheet } from "./flat-picture";
import { clipOf, opacityOf, turnOf } from "./placing";
import {
  breaksInsideWord,
  brokenLines,
  fontMetrics,
  fontOf,
  isUnderlined,
  lineHeightOf,
  withSingleSpaces,
} from "./words";

const SHOWN_WORDS = 40;

/** Turns the words an HTML element holds into a shape for each line. Runs in the page. */
export function addHtmlWords({
  node,
  order,
  parent,
  sheet,
}: {
  node: Text;
  /** Which of its parent's texts this is. */
  order: number;
  parent: Element;
  sheet: Sheet;
}): void {
  const { frame, placed, problems } = sheet;
  const style = getComputedStyle(parent);
  const color = colorOf(style.color);
  const metrics = fontMetrics(style);

  if (!color || !metrics) {
    return;
  }

  const turn = turnOf(parent, sheet);
  const lines = brokenLines(node, parent, turn ?? 0);

  if (breaksInsideWord(lines)) {
    problems.push(
      `the words “${node.data.trim().slice(0, SHOWN_WORDS)}” break in the middle of a word`,
    );
  }

  const rect = parent.getBoundingClientRect();

  const middle = {
    x: rect.left + rect.width / 2 - frame.left,
    y: rect.top + rect.height / 2 - frame.top,
  };

  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = metrics;

  const look = {
    clip: clipOf(parent, sheet),
    font: fontOf(style),
    opacity: opacityOf(parent, sheet),
    pivot: turn ? { x: rounded(middle.x), y: rounded(middle.y) } : undefined,
    turn,
    underline: isUnderlined(style),
  };

  for (const [index, line] of lines.entries()) {
    const text = withSingleSpaces(line.text).trim();

    if (text) {
      // Turned words are placed as if they weren't, around their box's middle.
      const start = turn
        ? {
            x: middle.x - (fontMetrics(style, text)?.width ?? 0) / 2,
            y: middle.y + (up - down) / 2 + (index - (lines.length - 1) / 2) * lineHeightOf(style),
          }
        : { x: line.left - frame.left, y: line.top - frame.top + up };

      placed.push({
        element: parent,
        part: `:words${order}-${index}`,
        shape: {
          ...look,
          color,
          kind: "text",
          size: rounded(cssNumber(style.fontSize)),
          text: style.textTransform === "uppercase" ? text.toLocaleUpperCase() : text,
          weight: Number(style.fontWeight),
          width: rounded(line.right - line.left),
          x: rounded(start.x),
          y: rounded(start.y),
        },
      });
    }
  }
}
