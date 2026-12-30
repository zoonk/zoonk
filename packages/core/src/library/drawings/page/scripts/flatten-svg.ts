import { colorOf, cssNumber, isGray, rounded, toDegrees } from "./css";
import { type Area, type ShapeBase, type Sheet, type Stroke } from "./flat-picture";
import { addSvgWords } from "./flatten-svg-words";
import { clipOf, opacityOf, tagOf } from "./placing";
import { type ToPanel, outlineOf } from "./svg-path";

/** Turns one SVG element into shapes. Runs in the page. */
export type SvgPlace = {
  base: ShapeBase;
  scale: number;
  sheet: Sheet;
  /** From the element's own coordinates to the picture's. */
  toPanel: ToPanel;
  turn: number | undefined;
};

function placeOf(sheet: Sheet, element: SVGGraphicsElement): SvgPlace | null {
  const matrix = element.getScreenCTM();

  return (
    matrix && {
      base: { clip: clipOf(element, sheet), opacity: opacityOf(element, sheet) },
      scale: Math.hypot(matrix.a, matrix.b),
      sheet,
      toPanel: (x, y) => {
        const point = new DOMPoint(x, y).matrixTransform(matrix);
        return [rounded(point.x - sheet.frame.left), rounded(point.y - sheet.frame.top)];
      },
      turn: rounded(toDegrees(Math.atan2(matrix.b, matrix.a))) || undefined,
    }
  );
}

function addSvgImage(
  element: SVGImageElement,
  style: CSSStyleDeclaration,
  { base, scale, sheet, toPanel, turn }: SvgPlace,
): void {
  const width = element.width.baseVal.value;
  const height = element.height.baseVal.value;

  const [middleX, middleY] = toPanel(
    element.x.baseVal.value + width / 2,
    element.y.baseVal.value + height / 2,
  );

  sheet.placed.push({
    element,
    part: ":img",
    shape: {
      ...base,
      gray: isGray(style),
      height: rounded(height * scale),
      icon: element.dataset.icon ?? "",
      kind: "image",
      turn,
      width: rounded(width * scale),
      x: rounded(middleX - (width * scale) / 2),
      y: rounded(middleY - (height * scale) / 2),
    },
  });
}

function strokeOf(style: CSSStyleDeclaration, scale: number): Stroke {
  const width = cssNumber(style.strokeWidth) * scale;
  const stroke = width > 0 ? colorOf(style.stroke, Number(style.strokeOpacity)) : undefined;

  if (!stroke) {
    return {};
  }

  return {
    cap: style.strokeLinecap === "butt" ? undefined : style.strokeLinecap,
    dash:
      style.strokeDasharray === "none"
        ? undefined
        : style.strokeDasharray.split(/[ ,]+/u).map((one) => rounded(cssNumber(one) * scale)),
    join: /round|bevel/u.test(style.strokeLinejoin) ? style.strokeLinejoin : undefined,
    stroke,
    strokeWidth: rounded(width),
  };
}

/** A circle's or a straight rectangle's place on the panel, which needs no outline. */
function flatArea(
  element: SVGGraphicsElement,
  style: CSSStyleDeclaration,
  { scale, toPanel, turn }: SvgPlace,
): (Area & { round: number }) | null {
  if (element instanceof SVGCircleElement) {
    const size = element.r.baseVal.value * scale * 2;
    const [x, y] = toPanel(element.cx.baseVal.value, element.cy.baseVal.value);
    return { height: size, round: size / 2, width: size, x: x - size / 2, y: y - size / 2 };
  }

  if (!(element instanceof SVGRectElement) || turn !== undefined) {
    return null;
  }

  const width = element.width.baseVal.value * scale;
  const height = element.height.baseVal.value * scale;
  const radius = Math.max(cssNumber(style.rx), cssNumber(style.ry)) * scale;
  const [x, y] = toPanel(element.x.baseVal.value, element.y.baseVal.value);
  return { height, round: Math.min(radius, width / 2, height / 2), width, x, y };
}

function addSvgShape(
  element: SVGGraphicsElement,
  style: CSSStyleDeclaration,
  place: SvgPlace,
): void {
  const { base, scale, sheet, toPanel } = place;
  const fill = colorOf(style.fill, Number(style.fillOpacity));
  const stroke = strokeOf(style, scale);

  if (/url/u.test(style.fill + style.stroke)) {
    sheet.problems.push(
      `${tagOf(element)} is painted with a pattern or a gradient: use flat colors`,
    );
  }

  if (!fill && !stroke.stroke) {
    return;
  }

  const look = { ...base, fill, ...stroke };
  const area = flatArea(element, style, place);

  if (area) {
    if (area.width > 0 && area.height > 0) {
      sheet.placed.push({
        element,
        part: ":box",
        shape: {
          ...look,
          height: rounded(area.height),
          kind: "box",
          round: rounded(area.round) || undefined,
          width: rounded(area.width),
          x: rounded(area.x),
          y: rounded(area.y),
        },
      });
    }

    return;
  }

  const outline = outlineOf(element, toPanel);

  if (outline) {
    sheet.placed.push({ element, part: ":path", shape: { ...look, kind: "path", outline } });
  }
}

export function addSvg(
  sheet: Sheet,
  element: SVGGraphicsElement,
  style: CSSStyleDeclaration,
): void {
  const place = placeOf(sheet, element);

  if (!place) {
    return;
  }

  if (element instanceof SVGImageElement) {
    addSvgImage(element, style, place);
  } else if (element instanceof SVGTextElement) {
    addSvgWords(element, place);
  } else {
    addSvgShape(element, style, place);
  }
}
