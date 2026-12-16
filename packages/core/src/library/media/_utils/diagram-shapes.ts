import "server-only";
import { type DefaultTreeAdapterMap, parseFragment } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

const ELEMENTS = new Set([
  "circle",
  "clipPath",
  "defs",
  "ellipse",
  "g",
  "line",
  "path",
  "polygon",
  "polyline",
  "rect",
]);

const ATTRIBUTES = new Set([
  "clip-path",
  "clip-rule",
  "cx",
  "cy",
  "d",
  "fill",
  "fill-opacity",
  "fill-rule",
  "height",
  "id",
  "opacity",
  "points",
  "r",
  "rx",
  "ry",
  "stroke",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "stroke-width",
  "transform",
  "width",
  "x",
  "x1",
  "x2",
  "y",
  "y1",
  "y2",
]);

/** Numbers, colors, path data and transforms; `url(#id)` only points inside the drawing. */
const SAFE_VALUE = /^(?:url\(#[\w-]+\)|[\w\s#%+,.()-]*)$/u;

const MAX_SHAPES = 1500;

/** What's wrong with a drawing that can't be used, in words its next drawing can act on. */
export class DiagramFlawError extends Error {
  override name = "DiagramFlawError";
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function writeElement(element: Element): string {
  if (!ELEMENTS.has(element.tagName)) {
    throw new DiagramFlawError(`it uses a ${element.tagName} element, which isn't allowed`);
  }

  const attributes = element.attrs
    .filter(({ name, value }) => ATTRIBUTES.has(name) && SAFE_VALUE.test(value))
    .map(({ name, value }) => ` ${name}="${value}"`)
    .join("");

  return `<${element.tagName}${attributes}>${writeNodes(element.childNodes)}</${element.tagName}>`;
}

function writeNodes(nodes: readonly Node[]): string {
  return nodes
    .filter((node) => isElement(node))
    .map((node) => writeElement(node))
    .join("");
}

/**
 * The shapes a model wrote, written again from our own list of elements and attributes, so nothing
 * else it put there (text, styles, scripts, links) reaches the renderer.
 */
export function readDiagramShapes(shapes: string): string {
  const [svg] = parseFragment(`<svg>${shapes}</svg>`).childNodes;
  const drawn = svg && isElement(svg) ? writeNodes(svg.childNodes) : "";
  const count = drawn.split("</").length - 1;

  if (count === 0 || count > MAX_SHAPES) {
    throw new DiagramFlawError(`it has ${String(count)} shapes`);
  }

  return drawn;
}
