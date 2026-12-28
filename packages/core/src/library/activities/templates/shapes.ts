import { z } from "zod";
import { explanationSchema, labelSchema } from "../../steps/contract/content-schemas";
import { expressionSchema, identifierSchema } from "../activity-schemas";
import { vectorLayerSchema } from "../vector-layer";
import { spectralColor } from "./_utils/spectral-color";
import { evaluateOrNull } from "./_utils/template-helpers";

const coordinate = expressionSchema;

/** Light people see, in nanometres: a spectrum's line is drawn in the color of its wavelength. */
const VISIBLE_NM = { max: 780, min: 380 } as const;

const common = {
  description: explanationSchema.optional(),
  opacity: coordinate.optional(),
  tone: z.enum(["accent", "background", "highlight", "ink", "secondary"]).optional(),
  wavelength: z.number().min(VISIBLE_NM.min).max(VISIBLE_NM.max).optional(),
  when: z.strictObject({ name: identifierSchema, values: z.array(z.number()).min(1) }).optional(),
  x: coordinate,
  y: coordinate,
};

const writtenPrimitive = z.discriminatedUnion("kind", [
  z.strictObject({
    ...common,
    arrow: z.boolean().optional().describe("Draws a head at (x2, y2): a vector, a force, a flow"),
    kind: z.literal("line"),
    x2: coordinate,
    y2: coordinate,
  }),
  z.strictObject({
    ...common,
    height: coordinate,
    kind: z.literal("rectangle"),
    width: coordinate,
  }),
  z.strictObject({ ...common, kind: z.literal("ellipse"), rx: coordinate, ry: coordinate }),
  z.strictObject({ ...common, kind: z.literal("text"), size: coordinate, text: labelSchema }),
]);

const primitive = z.discriminatedUnion("kind", [
  ...writtenPrimitive.options,
  z.strictObject({
    ...common,
    kind: z.literal("part"),
    layers: z.array(vectorLayerSchema),
    part: z.enum(["pot", "soilBelow", "rootBall", "soilAround", "crown"]),
  }),
]);
export const shapesSchema = z.strictObject({
  alt: explanationSchema,
  items: z.array(primitive).min(1),
});
export const writtenShapes = shapesSchema.extend({ items: z.array(writtenPrimitive).min(1) });
type Shape = z.output<typeof primitive>;
type Values = Readonly<Record<string, number>>;
const WIDTH = 320;
const HEIGHT = 200;

function inside(x: number, y: number) {
  return x >= 0 && x <= WIDTH && y >= 0 && y <= HEIGHT;
}

function visibleOpacity(opacity: number) {
  return opacity >= 0 && opacity <= 1;
}

function draw(item: Shape, values: Values) {
  const number = (expression: string) => evaluateOrNull(expression, values) ?? Number.NaN;
  const x = number(item.x);
  const y = number(item.y);
  const opacity = number(item.opacity ?? "1");

  if (!(inside(x, y) && visibleOpacity(opacity))) {
    return null;
  }

  const base = { description: item.description, opacity, tone: item.tone ?? "accent", x, y };

  switch (item.kind) {
    case "part":
      return { ...base, kind: item.kind, layers: item.layers, part: item.part };
    case "line": {
      const x2 = number(item.x2);
      const y2 = number(item.y2);

      return inside(x2, y2)
        ? { ...base, arrow: Boolean(item.arrow), kind: item.kind, x2, y2 }
        : null;
    }
    case "rectangle": {
      const width = number(item.width);
      const height = number(item.height);

      return width > 0 && height > 0 && inside(x + width, y + height)
        ? { ...base, height, kind: item.kind, width }
        : null;
    }
    case "ellipse": {
      const rx = number(item.rx);
      const ry = number(item.ry);

      return rx > 0 && ry > 0 && inside(x - rx, y - ry) && inside(x + rx, y + ry)
        ? { ...base, kind: item.kind, rx, ry }
        : null;
    }
    case "text": {
      const size = number(item.size);
      return size > 0 && size <= y ? { ...base, kind: item.kind, size, text: item.text } : null;
    }
    default:
      return item satisfies never;
  }
}

export function drawShapes(shapes: z.output<typeof shapesSchema>, values: Values) {
  const visible = shapes.items.filter(
    ({ when }) => !when || when.values.some((value) => values[when.name] === value),
  );

  const drawn = visible.map((item) => {
    const mark = draw(item, values);
    return mark && { ...mark, color: item.wavelength ? spectralColor(item.wavelength) : null };
  });

  return drawn.some((item) => item === null) || !drawn.some((item) => item && item.opacity > 0)
    ? null
    : drawn.filter((item) => item !== null).filter((item) => item.opacity > 0);
}

type Drawn = NonNullable<ReturnType<typeof drawShapes>>[number];

/** A phone draws a label no smaller than this, in drawing units, so a small label grows. */
const MIN_LABEL_SIZE = 11;
const GLYPH_WIDTH = 0.55;
const ASCENT = 0.8;
const LABEL_TOLERANCE = 1;

type Box = { bottom: number; left: number; right: number; top: number };

function labelBox(item: Extract<Drawn, { kind: "text" }>): Box {
  const size = Math.max(item.size, MIN_LABEL_SIZE);
  const width = item.text.length * size * GLYPH_WIDTH;

  return {
    bottom: item.y + size * (1 - ASCENT),
    left: item.x,
    right: item.x + width,
    top: item.y - size * ASCENT,
  };
}

function overlaps(first: Box, second: Box) {
  return (
    Math.min(first.right, second.right) - Math.max(first.left, second.left) > LABEL_TOLERANCE &&
    Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > LABEL_TOLERANCE
  );
}

function corners(box: Box) {
  return [
    [box.left, box.top],
    [box.right, box.top],
    [box.left, box.bottom],
    [box.right, box.bottom],
  ] as const;
}

/**
 * Whether a mark's edge or body crosses a label. A label drawn over a rectangle or an ellipse that
 * holds it whole names that shape, so it doesn't clash.
 */
function markCrosses(mark: Drawn, label: Box, drawnOver: boolean) {
  const inner = {
    bottom: label.bottom - LABEL_TOLERANCE,
    left: label.left + LABEL_TOLERANCE,
    right: label.right - LABEL_TOLERANCE,
    top: label.top + LABEL_TOLERANCE,
  };

  switch (mark.kind) {
    case "rectangle": {
      const box = {
        bottom: mark.y + mark.height,
        left: mark.x,
        right: mark.x + mark.width,
        top: mark.y,
      };

      const holds = corners(inner).every(
        ([x, y]) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
      );

      return overlaps(box, label) && !(holds && drawnOver);
    }
    case "ellipse": {
      const reach = (x: number, y: number) =>
        ((x - mark.x) / mark.rx) ** 2 + ((y - mark.y) / mark.ry) ** 2;

      const nearest = reach(
        Math.min(Math.max(mark.x, inner.left), inner.right),
        Math.min(Math.max(mark.y, inner.top), inner.bottom),
      );

      const holds = corners(inner).every(([x, y]) => reach(x, y) <= 1);

      return nearest < 1 && !(holds && drawnOver);
    }
    case "part":
    case "line":
    case "text":
      return false;
    default:
      return mark satisfies never;
  }
}

function markName(mark: Drawn) {
  if (mark.kind === "text") {
    return `label "${mark.text}"`;
  }

  return mark.description
    ? `the ${mark.kind} "${mark.description}"`
    : `the ${mark.kind} at (${mark.x}, ${mark.y})`;
}

/**
 * A label of one drawing and a label, rectangle or ellipse that covers it, as a phone draws them;
 * null when nothing does.
 */
export function findLabelClash(drawn: readonly Drawn[]): [string, string] | null {
  const labels = drawn.flatMap((item, order) =>
    item.kind === "text" ? [{ box: labelBox(item), item, order }] : [],
  );

  for (const [index, label] of labels.entries()) {
    const other =
      labels.slice(index + 1).find(({ box }) => overlaps(label.box, box))?.item ??
      drawn.find((mark, order) => markCrosses(mark, label.box, order < label.order));

    if (other) {
      return [`label "${label.item.text}"`, markName(other)];
    }
  }

  return null;
}
