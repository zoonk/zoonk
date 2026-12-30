import { borderDash, colorOf, cssNumber, isGray, rounded } from "./css";
import { type Area, type ShapeBase, type Sheet } from "./flat-picture";
import { clipOf, opacityOf, tagOf, turnOf } from "./placing";
import { type Point } from "./svg-path";

/** Turns an HTML element's own box and borders into shapes. Runs in the page. */
type SideName = "bottom" | "left" | "right" | "top";
type Side = { color: string | undefined; name: SideName; style: string; width: number };

function readSide(style: CSSStyleDeclaration, name: SideName): Side {
  const line = style.getPropertyValue(`border-${name}-style`);

  return {
    color: colorOf(style.getPropertyValue(`border-${name}-color`)),
    name,
    style: line,
    width: line === "none" ? 0 : cssNumber(style.getPropertyValue(`border-${name}-width`)),
  };
}

/** Its own box before it was turned, by its middle. */
function areaOf(element: HTMLElement, { frame }: Sheet, isTurned: boolean): Area {
  const rect = element.getBoundingClientRect();

  const [width, height] = isTurned
    ? [element.offsetWidth, element.offsetHeight]
    : [rect.width, rect.height];

  return {
    height,
    width,
    x: rect.left + rect.width / 2 - width / 2 - frame.left,
    y: rect.top + rect.height / 2 - height / 2 - frame.top,
  };
}

/** A border's two ends, along its middle. */
function borderEnds({ height, width, x, y }: Area, side: Side): [Point, Point] {
  const half = side.width / 2;

  switch (side.name) {
    case "top":
      return [
        [x, y + half],
        [x + width, y + half],
      ];
    case "right":
      return [
        [x + width - half, y],
        [x + width - half, y + height],
      ];
    case "bottom":
      return [
        [x, y + height - half],
        [x + width, y + height - half],
      ];
    case "left":
      return [
        [x + half, y],
        [x + half, y + height],
      ];
    default:
      return side.name satisfies never;
  }
}

/** A box for each line of words that go on to the next one, and one for anything else. */
function areasOf(element: HTMLElement, sheet: Sheet, isTurned: boolean): Area[] {
  const lines = [...element.getClientRects()];

  return isTurned || lines.length < 2
    ? [areaOf(element, sheet, isTurned)]
    : lines.map(({ height, left, top, width }) => ({
        height,
        width,
        x: left - sheet.frame.left,
        y: top - sheet.frame.top,
      }));
}

type HtmlBox = {
  area: Area;
  base: ShapeBase;
  element: HTMLElement;
  /** Which of its lines this is, in the names of its shapes. */
  line: string;
  sheet: Sheet;
  style: CSSStyleDeclaration;
};

function addBorders({ area, base, element, line, sheet }: HtmlBox, sides: readonly Side[]): void {
  for (const side of sides) {
    if (side.color && side.width > 0) {
      const [from, to] = borderEnds(area, side).map((end) =>
        end.map((one) => rounded(one)).join(" "),
      );

      sheet.placed.push({
        element,
        part: `:${side.name}${line}`,
        shape: {
          ...base,
          dash: borderDash(side.style, side.width),
          kind: "path",
          outline: `M${from}L${to}`,
          stroke: side.color,
          strokeWidth: rounded(side.width),
        },
      });
    }
  }
}

/** The corners of its border's middle line, which is where a stroke is drawn. */
function cornersOf(style: CSSStyleDeclaration, { height, width }: Area, inset: number): number[] {
  return [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map((one) => rounded(Math.max(0, Math.min(cssNumber(one), width / 2, height / 2) - inset)));
}

/** One border all around is the box's own stroke, and none has width 0. */
function addBox({ area, base, element, line, sheet, style }: HtmlBox, border: Side | null): void {
  const fill = colorOf(style.backgroundColor);
  const edge = border && border.width > 0 && border.color ? border : null;

  if (!fill && !edge) {
    return;
  }

  const inset = (border?.width ?? 0) / 2;
  const corners = cornersOf(style, area, inset);
  const isRegular = corners.every((one) => one === corners[0]);

  sheet.placed.push({
    element,
    part: `:box${line}`,
    shape: {
      ...base,
      corners: isRegular ? undefined : corners,
      dash: edge ? borderDash(edge.style, edge.width) : undefined,
      fill,
      height: rounded(area.height - inset * 2),
      kind: "box",
      round: (isRegular && corners[0]) || undefined,
      stroke: edge?.color,
      strokeWidth: edge ? rounded(edge.width) : undefined,
      width: rounded(area.width - inset * 2),
      x: rounded(area.x + inset),
      y: rounded(area.y + inset),
    },
  });
}

export function addHtml(sheet: Sheet, element: HTMLElement, style: CSSStyleDeclaration): void {
  const turn = turnOf(element, sheet);
  const area = areaOf(element, sheet, turn !== undefined);

  if (area.width <= 0 || area.height <= 0) {
    return;
  }

  const base = { clip: clipOf(element, sheet), opacity: opacityOf(element, sheet), turn };

  if (element.dataset.icon !== undefined) {
    sheet.placed.push({
      element,
      part: ":img",
      shape: {
        ...base,
        gray: isGray(style),
        height: rounded(area.height),
        icon: element.dataset.icon,
        kind: "image",
        width: rounded(area.width),
        x: rounded(area.x),
        y: rounded(area.y),
      },
    });

    return;
  }

  if (style.backgroundImage !== "none") {
    sheet.problems.push(
      `${tagOf(element)} has a gradient or a background picture: use flat colors`,
    );
  }

  const top = readSide(style, "top");
  const others = (["right", "bottom", "left"] as const).map((name) => readSide(style, name));

  const isEven = others.every(
    (one) => one.width === top.width && one.style === top.style && one.color === top.color,
  );

  for (const [index, one] of areasOf(element, sheet, turn !== undefined).entries()) {
    const box = { area: one, base, element, line: index ? String(index) : "", sheet, style };
    addBox(box, isEven ? top : null);

    if (!isEven) {
      addBorders(box, [top, ...others]);
    }
  }
}
