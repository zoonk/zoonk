import { colorOf, cssNumber, rounded } from "./css";
import { type SvgPlace } from "./flatten-svg";
import { fontOf, isUnderlined, textNodesIn, withSingleSpaces } from "./words";

/** Where a run of an SVG text's letters starts and ends, on the panel. */
function wordEnds({
  element,
  first,
  text,
  toPanel,
}: {
  element: SVGTextElement;
  first: number;
  text: string;
  toPanel: SvgPlace["toPanel"];
}) {
  const last = element.getNumberOfChars() - 1;
  const from = first + text.length - text.trimStart().length;
  const to = Math.min(last, first + text.length - 1) - (text.length - text.trimEnd().length);
  const start = element.getStartPositionOfChar(Math.min(last, from));
  const end = element.getEndPositionOfChar(Math.max(from, to));

  return { end: toPanel(end.x, end.y), start: toPanel(start.x, start.y) };
}

/** Turns an SVG text into a shape for each run of words with its own look. Runs in the page. */
export function addSvgWords(element: SVGTextElement, place: SvgPlace): void {
  const { base, scale, sheet, toPanel, turn } = place;
  const count = element.getNumberOfChars();
  let first = 0;

  for (const [order, node] of textNodesIn(element).entries()) {
    const parent = node.parentElement ?? element;
    const style = getComputedStyle(parent);
    const text = withSingleSpaces(node.data);
    const color = colorOf(style.fill);

    if (text.trim() && color && first < count) {
      const { end, start } = wordEnds({ element, first, text, toPanel });
      const [x, y] = start;

      const halo =
        style.stroke !== "none" && style.paintOrder.startsWith("stroke")
          ? colorOf(style.stroke)
          : undefined;

      sheet.placed.push({
        element: parent,
        part: `:words${order}`,
        shape: {
          ...base,
          anchor: style.textAnchor === "start" ? undefined : style.textAnchor,
          color,
          font: fontOf(style),
          halo: halo
            ? { color: halo, width: rounded(cssNumber(style.strokeWidth) * scale) }
            : undefined,
          kind: "text",
          pivot: turn ? { x, y } : undefined,
          size: rounded(cssNumber(style.fontSize) * scale),
          text: text.trim(),
          turn,
          underline: isUnderlined(style),
          weight: Number(style.fontWeight),
          width: rounded(Math.hypot(end[0] - x, end[1] - y)),
          x,
          y,
        },
      });
    }

    first += text.length;
  }
}
