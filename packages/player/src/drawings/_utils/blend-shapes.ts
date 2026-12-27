import { type DrawingArea } from "@zoonk/core/library/drawings/drawing-contract";
import { mixInks, mixNumbers } from "./drawing-ink";
import { type PaintedShape, type PaintedShapeOf } from "./painted-shapes";

const OUTLINE_NUMBER = /-?\d+(?:\.\d+)?/gu;

function outlineSteps(outline: string): string {
  return outline.replaceAll(/[^A-Z]+/gu, "");
}

function bendOutline(from: string, to: string, progress: number): string {
  const starts = from.match(OUTLINE_NUMBER) ?? [];
  const ends = to.match(OUTLINE_NUMBER) ?? [];

  const numbers = ends.map((end, index) =>
    mixNumbers(Number(starts[index] ?? end), Number(end), progress).toFixed(2),
  );

  return to
    .split(OUTLINE_NUMBER)
    .map((step, index) => `${step}${numbers[index] ?? ""}`)
    .join("");
}

/** A number with a short name or unit, such as "sobe 42 cm", which counts on in its place. */
const AMOUNT = /^\D{0,12}\d[\d.,]*\D{0,8}$/u;

function turnsInto(from: PaintedShape, to: PaintedShape): boolean {
  if (from.kind === "path" && to.kind === "path") {
    return outlineSteps(from.outline) === outlineSteps(to.outline);
  }

  if (from.kind === "image" && to.kind === "image") {
    return from.icon === to.icon;
  }

  if (from.kind === "text" && to.kind === "text") {
    return from.text === to.text || (AMOUNT.test(from.text) && AMOUNT.test(to.text));
  }

  return from.kind === to.kind;
}

const MEASURES = ["height", "opacity", "size", "strokeWidth", "turn", "width", "x", "y"] as const;

type Measures = Partial<Record<(typeof MEASURES)[number], number>>;

const UNSAID: Measures = { opacity: 1, turn: 0 };

function blendMeasures(from: Measures, to: Measures, progress: number): Measures {
  return Object.fromEntries(
    MEASURES.flatMap((name) => {
      const start = from[name] ?? UNSAID[name];
      const end = to[name] ?? UNSAID[name];

      return start === undefined || end === undefined || start === end
        ? []
        : [[name, mixNumbers(start, end, progress)]];
    }),
  );
}

type Clip = DrawingArea & { round?: number };

function blendClip(from: Clip, to: Clip, progress: number): Clip {
  return {
    height: mixNumbers(from.height, to.height, progress),
    round: mixNumbers(from.round ?? 0, to.round ?? 0, progress),
    width: mixNumbers(from.width, to.width, progress),
    x: mixNumbers(from.x, to.x, progress),
    y: mixNumbers(from.y, to.y, progress),
  };
}

function blendFrame(from: PaintedShape, to: PaintedShape, progress: number) {
  return {
    ...blendMeasures(from, to, progress),
    ...(from.clip && to.clip && { clip: blendClip(from.clip, to.clip, progress) }),
    ...(from.pivot &&
      to.pivot && {
        pivot: {
          x: mixNumbers(from.pivot.x, to.pivot.x, progress),
          y: mixNumbers(from.pivot.y, to.pivot.y, progress),
        },
      }),
  };
}

type Stroked = PaintedShapeOf<"box" | "path">;

function blendStroke(from: Stroked, to: Stroked, progress: number) {
  return {
    fill: mixInks(from.fill, to.fill, progress),
    stroke: mixInks(from.stroke, to.stroke, progress),
    ...(from.stroke && !to.stroke && { strokeWidth: from.strokeWidth }),
  };
}

function blendText(
  from: PaintedShapeOf<"text">,
  to: PaintedShapeOf<"text">,
  progress: number,
): Pick<PaintedShapeOf<"text">, "color" | "text"> {
  return {
    color: mixInks(from.color, to.color, progress) ?? to.color,
    text: progress < 1 - progress ? from.text : to.text,
  };
}

function blendShape(from: PaintedShape, to: PaintedShape, progress: number): PaintedShape {
  const frame = blendFrame(from, to, progress);

  if (from.kind === "box" && to.kind === "box") {
    const round =
      from.corners || to.corners ? to.round : mixNumbers(from.round ?? 0, to.round ?? 0, progress);

    return { ...to, ...frame, ...blendStroke(from, to, progress), round };
  }

  if (from.kind === "path" && to.kind === "path") {
    return {
      ...to,
      ...frame,
      ...blendStroke(from, to, progress),
      outline: bendOutline(from.outline, to.outline, progress),
    };
  }

  return from.kind === "text" && to.kind === "text"
    ? { ...to, ...frame, ...blendText(from, to, progress) }
    : { ...to, ...frame };
}

function fade(shape: PaintedShape, amount: number): PaintedShape {
  return { ...shape, opacity: (shape.opacity ?? 1) * Math.min(1, Math.max(0, amount)) };
}

/** When the old words have left, and when the new ones start to come. */
const WORDS_GONE = 0.4;

/** Words never sit on other words, so the old ones leave first. Anything else melts into the next. */
function replaceShape(from: PaintedShape, to: PaintedShape, progress: number): PaintedShape[] {
  const old = { ...from, id: `${to.id}~` };

  return from.kind === "text" || to.kind === "text"
    ? [fade(old, 1 - progress / WORDS_GONE), fade(to, (progress - WORDS_GONE) / (1 - WORDS_GONE))]
    : [fade(old, (1 - progress) * 2), fade(to, progress * 2)];
}

/** What leaves, by the shape it was drawn over, so it goes from its own depth. */
function groupLeaving(
  from: readonly PaintedShape[],
  to: readonly PaintedShape[],
): Map<string | null, PaintedShape[]> {
  const staying = new Set(to.map((shape) => shape.id));

  return Map.groupBy(
    from.filter((shape) => !staying.has(shape.id)),
    (shape) =>
      from.slice(0, from.indexOf(shape)).findLast((under) => staying.has(under.id))?.id ?? null,
  );
}

/** One picture on its way to the next: what has the same id in both moves, and the rest fades. */
export function blendShapes(
  from: readonly PaintedShape[],
  to: readonly PaintedShape[],
  progress: number,
): readonly PaintedShape[] {
  if (progress <= 0 || from === to) {
    return from;
  }

  if (progress >= 1) {
    return to;
  }

  const before = new Map(from.map((shape) => [shape.id, shape]));
  const leaving = groupLeaving(from, to);

  const leave = (over: string | null) =>
    (leaving.get(over) ?? []).map((shape) => fade(shape, 1 - progress * 2));

  const arrive = (shape: PaintedShape) => {
    const old = before.get(shape.id);

    if (!old) {
      return [fade(shape, progress)];
    }

    return turnsInto(old, shape)
      ? [blendShape(old, shape, progress)]
      : replaceShape(old, shape, progress);
  };

  return [...leave(null), ...to.flatMap((shape) => [...arrive(shape), ...leave(shape.id)])];
}
