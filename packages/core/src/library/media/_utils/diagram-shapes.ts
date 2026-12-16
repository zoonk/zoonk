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

/** Numbers, colors, path data and transforms. */
const PLAIN_VALUE = /^[\w\s#%+,.()-]*$/u;

/** Points at a clip the drawing defines, never outside it. */
const OWN_CLIP = /^url\(\s*["']?#(?<id>[\w-]+)["']?\s*\)$/u;

const MAX_SHAPES = 1500;

const QUOTED_VALUE_LENGTH = 40;

/** What's wrong with a drawing that can't be used, in words its next drawing can act on. */
export class DiagramFlawError extends Error {
  override name = "DiagramFlawError";
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

/** Leaving out an attribute would change what's drawn, so one we don't know refuses the drawing. */
function writeAttribute({ name, value }: { name: string; value: string }): string {
  const clip = OWN_CLIP.exec(value)?.groups?.id;

  if (ATTRIBUTES.has(name) && clip) {
    return ` ${name}="url(#${clip})"`;
  }

  if (ATTRIBUTES.has(name) && PLAIN_VALUE.test(value)) {
    return ` ${name}="${value}"`;
  }

  throw new DiagramFlawError(
    `it uses ${name}="${value.slice(0, QUOTED_VALUE_LENGTH)}", which isn't allowed`,
  );
}

function writeElement(element: Element): string {
  if (!ELEMENTS.has(element.tagName)) {
    throw new DiagramFlawError(`it uses a ${element.tagName} element, which isn't allowed`);
  }

  const attributes = element.attrs.map((attribute) => writeAttribute(attribute)).join("");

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
