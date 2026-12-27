import { rounded } from "./css";
import {
  type FlatPicture,
  type FlatShape,
  type NewShape,
  type PlacedShape,
  type Sheet,
} from "./flat-picture";
import { addHtml } from "./flatten-html";
import { addHtmlWords } from "./flatten-html-words";
import { addSvg } from "./flatten-svg";
import { spotOf, tagOf, upTo } from "./placing";
import { type Point } from "./svg-path";

/**
 * Turns a picture written as markup into the few things any app can draw by itself: boxes, lines,
 * words and pictures, each with its place in pixels. The browser lays it out here, once. Runs in the
 * page, for one color scheme at a time.
 */
const SVG = "http://www.w3.org/2000/svg";
const NOT_DRAWN = new Set(["clipPath", "defs", "mask", "title"]);

const LOOKS = ["text", "icon", "outline", "width", "height", "x", "y"] as const;

function looksOf(shape: NewShape): string {
  const values = new Map<string, unknown>(Object.entries(shape));
  return JSON.stringify([shape.kind, ...LOOKS.map((name) => values.get(name))]);
}

/**
 * What makes a shape the same one in two pictures. Inside an element with an `id`, it's that id and
 * where the shape sits in it, so it moves with it. Anywhere else, it's what the shape looks like, so
 * what didn't change stays still and what did fades over.
 */
function shapeId({ element, part, shape }: PlacedShape, box: Element): string {
  const above = upTo(element, box);
  const owner = above.findIndex((one) => one.id);

  if (owner === -1) {
    return `~${looksOf(shape)}`;
  }

  const way = above.slice(0, owner).map((one) => {
    const alike = [...(one.parentElement?.children ?? [])].filter(
      (other) => other.tagName === one.tagName,
    );

    return `${one.tagName.toLowerCase()}${alike.indexOf(one)}`;
  });

  return `${above[owner]?.id ?? ""}/${way.toReversed().join("/")}${part}`;
}

function withIds({ box, placed }: Sheet): FlatShape[] {
  const used = new Map<string, number>();

  return placed.map((one) => {
    const id = shapeId(one, box);
    const times = used.get(id) ?? 0;
    used.set(id, times + 1);
    const isDetail = one.element.closest("[data-stamp], [data-control]") !== null;

    return { ...one.shape, ...(isDetail && { detail: true }), id: times ? `${id}#${times}` : id };
  });
}

function walkSvg(sheet: Sheet, element: Element, style: CSSStyleDeclaration): void {
  if (NOT_DRAWN.has(element.tagName)) {
    return;
  }

  if (style.clipPath !== "none" && element.tagName !== "svg") {
    sheet.problems.push(`${tagOf(element)} is cut with a clip path: draw the shape itself`);
  }

  if (["g", "svg"].includes(element.tagName)) {
    [...element.children].forEach((child) => walk(sheet, child));
  } else if (element instanceof SVGGraphicsElement) {
    addSvg(sheet, element, style);
  }
}

function walk(sheet: Sheet, element: Element): void {
  const style = getComputedStyle(element);

  if (style.display === "none" || style.visibility === "hidden") {
    return;
  }

  if (element.namespaceURI === SVG) {
    walkSvg(sheet, element, style);
    return;
  }

  if (element !== sheet.box && element instanceof HTMLElement) {
    addHtml(sheet, element, style);
  }

  let order = 0;

  for (const node of element.childNodes) {
    if (node instanceof Text) {
      addHtmlWords({ node, order, parent: element, sheet });
      order += 1;
    } else if (node instanceof Element) {
      walk(sheet, node);
    }
  }
}

function flattenPicture(box: Element): FlatPicture {
  const sheet: Sheet = { box, frame: box.getBoundingClientRect(), placed: [], problems: [] };
  walk(sheet, box);

  return {
    height: rounded(sheet.frame.height),
    problems: sheet.problems,
    shapes: withIds(sheet),
    spots: Object.fromEntries(
      [...box.querySelectorAll("[id]")].map((one) => [one.id, spotOf(one, sheet)]),
    ),
  };
}

/** Called in the page by its name. @public */
export function flattenPage(): FlatPicture[] {
  return [...document.querySelectorAll("[data-picture]")].map((box) => flattenPicture(box));
}

/** The middle of something in each picture, or null where it isn't. @public */
export function middlesOf(id: string): (Point | null)[] {
  return [...document.querySelectorAll("[data-picture]")].map((box) => {
    const rect = box.querySelector(`[id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
    const frame = box.getBoundingClientRect();

    return rect
      ? [rect.left + rect.width / 2 - frame.left, rect.top + rect.height / 2 - frame.top]
      : null;
  });
}
