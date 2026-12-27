import "server-only";
import { type DefaultTreeAdapterMap, parseFragment } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

const TAGS = new Set(
  `b br circle clippath defs div ellipse g hr i image img li line ol p path polygon polyline rect
  span strong sub sup svg table tbody td text th thead title tr tspan ul`.split(/\s+/u),
);

const ATTRIBUTES = new Set(
  `alignment-baseline alt aria-hidden aria-label class clip-path clip-rule clippathunits colspan
  cx cy d data-control data-icon data-stamp dir dominant-baseline dx dy fill fill-opacity fill-rule
  font-family font-size font-style font-weight height id lang lengthadjust letter-spacing opacity
  overflow paint-order pathlength points preserveaspectratio r role rotate rowspan rx ry
  shape-rendering start stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin
  stroke-miterlimit stroke-opacity stroke-width style text-anchor text-decoration text-rendering
  textlength title transform transform-origin vector-effect viewbox visibility width word-spacing
  x x1 x2 xml:space xmlns y y1 y2`.split(/\s+/u),
);

/** What makes a style fetch something. A backslash can spell any of it letter by letter. */
const LOADS = /(?:url|image|image-set|src|expression)\(|@import|javascript:|\\/iu;

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

/** Without recursion, because markup can be deeper than a call stack. */
function elementsIn(root: Node): Element[] {
  const nodes = [root];

  for (const node of nodes) {
    for (const child of "childNodes" in node ? node.childNodes : []) {
      nodes.push(child);
    }
  }

  return nodes.filter((node) => isElement(node));
}

function forbiddenOn({ attrs, tagName }: Element): string[] {
  if (!TAGS.has(tagName.toLowerCase())) {
    return [`there's no <${tagName}> here`];
  }

  return attrs.flatMap(({ name, value }) => {
    if (!ATTRIBUTES.has(name.toLowerCase())) {
      return [`<${tagName}> has ${name}, which no drawing can use: leave it out`];
    }

    return LOADS.test(value)
      ? [`<${tagName}> loads something in ${name}: draw it, or use a picture by its name`]
      : [];
  });
}

/**
 * What a picture has that no page may be given, in words its writer can act on. A program can reach
 * everything that runs beside it, so only what's read here, outside its engine, can be trusted.
 */
export function findForbidden(markup: string): string[] {
  const page = parseFragment(`<div><div>${markup}</div><span></span></div>`);
  const [around] = page.childNodes;

  // Pictures share a page, so one that leaves something open would swallow the next.
  const isClosed =
    page.childNodes.length === 1 &&
    around !== undefined &&
    isElement(around) &&
    around.childNodes.length === 2;

  return [
    ...elementsIn(page).flatMap((element) => forbiddenOn(element)),
    ...(isClosed ? [] : ["a picture's tags aren't closed where they were opened"]),
  ];
}
