import { cssNumber, rounded, toDegrees } from "./css";
import { type Area, type ShapeBase, type Sheet } from "./flat-picture";

/** Where an element sits: what it's in, and what that does to it. Runs in the page. */
const LEAST_FADE = 0.995;

/** The element and everything it's in, up to its picture. */
export function upTo(element: Element, box: Element): Element[] {
  const all: Element[] = [];

  for (let at: Element | null = element; at && at !== box; at = at.parentElement) {
    all.push(at);
  }

  return all;
}

export function tagOf(element: Element): string {
  return `<${element.tagName.toLowerCase()}>`;
}

export function opacityOf(element: Element, { box }: Sheet): number | undefined {
  const all = upTo(element, box).reduce(
    (sum, one) => sum * Number(getComputedStyle(one).opacity),
    1,
  );

  return all < LEAST_FADE ? rounded(all) : undefined;
}

/** How much an element is turned, by itself or by what it's in, in degrees. */
export function turnOf(element: Element, { box }: Sheet): number | undefined {
  const all = upTo(element, box).reduce((sum, one) => {
    const { rotate, transform } = getComputedStyle(one);
    const matrix = transform === "none" ? null : new DOMMatrix(transform);
    return sum + (matrix ? toDegrees(Math.atan2(matrix.b, matrix.a)) : 0) + cssNumber(rotate);
  }, 0);

  return rounded(all) || undefined;
}

/** An element's place in its picture, as the screen has it. */
export function spotOf(element: Element, { frame }: Sheet): Area & { round: number } {
  const rect = element.getBoundingClientRect();

  return {
    height: rounded(rect.height),
    round: rounded(cssNumber(getComputedStyle(element).borderTopLeftRadius)),
    width: rounded(rect.width),
    x: rounded(rect.left - frame.left),
    y: rounded(rect.top - frame.top),
  };
}

/** An `<svg>` inside another shows only what falls in its own window, wherever its shapes reach. */
function windowOf(svg: SVGSVGElement, { frame }: Sheet): Area | null {
  const outer = svg.parentElement instanceof SVGGraphicsElement && svg.parentElement.getScreenCTM();

  if (!outer) {
    return null;
  }

  const own = svg.transform.baseVal.consolidate()?.matrix;
  const matrix = own ? outer.multiply(own) : outer;
  const [left, top] = [svg.x.baseVal.value, svg.y.baseVal.value];
  const [right, bottom] = [left + svg.width.baseVal.value, top + svg.height.baseVal.value];

  const corners = [
    new DOMPoint(left, top),
    new DOMPoint(right, top),
    new DOMPoint(right, bottom),
    new DOMPoint(left, bottom),
  ].map((corner) => corner.matrixTransform(matrix));

  const [across, down] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const [x, y] = [Math.min(...across), Math.min(...down)];

  return {
    height: rounded(Math.max(...down) - y),
    width: rounded(Math.max(...across) - x),
    x: rounded(x - frame.left),
    y: rounded(y - frame.top),
  };
}

/** What cuts an element off: a box above it that hides what leaves it. */
export function clipOf(element: Element, sheet: Sheet): ShapeBase["clip"] {
  const cut = upTo(element, sheet.box)
    .slice(1)
    .find((one) => {
      const { overflowX, overflowY } = getComputedStyle(one);
      const isWhole = one instanceof SVGSVGElement && !one.ownerSVGElement;
      return !isWhole && /hidden|clip/u.test(overflowX + overflowY);
    });

  if (!cut) {
    return undefined;
  }

  if (cut instanceof SVGSVGElement) {
    return windowOf(cut, sheet) ?? undefined;
  }

  const { round, ...area } = spotOf(cut, sheet);
  return { ...area, round: round || undefined };
}
