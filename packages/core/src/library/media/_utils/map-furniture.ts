import "server-only";
import { type LessonMap, MAP_MARKS, type MapMark } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { safeAsync } from "@zoonk/utils/error";
import { MARK_RADIUS } from "./map-labels";
import { type MapRoom, boxAround, isClear } from "./map-room";
import { breakText } from "./map-text";
import { type Box, type PlacedLabel, moveLabel, placeLabel } from "./picture-labels";

type MapLabel = LessonMap["labels"][number];
type EdgePlace = Extract<MapLabel["place"], { kind: "edge" }>;
type LegendPlace = Extract<MapLabel["place"], { kind: "legend" }>;
type Point = { x: number; y: number };
type Size = { height: number; width: number };
type Corner = NonNullable<NonNullable<LessonMap["inset"]>["corner"]>;

const INK = "#334155";
export const LINE_WIDTH = 7;
export const BORDER = { color: "#7c8798", width: 3 } as const;

const DASHES = "18 14";
const MARGIN = 28;
const CORNERS: readonly Corner[] = ["bottomLeft", "bottomRight", "topLeft", "topRight"];

const LEGEND = { gap: 20, padding: 28, row: 22, sample: 60, swatch: 42, widest: 0.55 } as const;
const PANEL_BORDER = "#e2e8f0";

const STAR = { inner: 0.62, outer: 1.5, points: 5 } as const;
const STRIPE_GAP = 0.5;
const STRIPES = [-STRIPE_GAP, 0, STRIPE_GAP] as const;

const COMPASS = { arrow: 26, gap: 12 } as const;

export function cornerBox({
  canvas,
  corner,
  size,
}: {
  canvas: Size;
  corner: Corner;
  size: Size;
}): Box {
  return {
    ...size,
    x: corner.endsWith("Left") ? MARGIN : canvas.width - size.width - MARGIN,
    y: corner.startsWith("top") ? MARGIN : canvas.height - size.height - MARGIN,
  };
}

function drawDisc({
  at,
  fill,
  line,
  width,
}: {
  at: Point;
  fill: string;
  line: string;
  width: number;
}) {
  return `<circle cx="${String(at.x)}" cy="${String(at.y)}" r="${String(MARK_RADIUS)}" fill="${fill}" stroke="${line}" stroke-width="${String(width)}"/>`;
}

function drawStar(at: Point): string {
  const points = Array.from({ length: STAR.points * 2 }, (_, index) => {
    const reach = MARK_RADIUS * (index % 2 === 0 ? STAR.outer : STAR.inner);
    const angle = (index * Math.PI) / STAR.points;
    return `${(at.x + reach * Math.sin(angle)).toFixed(1)},${(at.y - reach * Math.cos(angle)).toFixed(1)}`;
  });

  return `<polygon points="${points.join(" ")}" fill="${INK}" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/>`;
}

function drawStripes(at: Point): string {
  const stripes = STRIPES.map((share) => {
    const y = String(at.y + share * MARK_RADIUS);
    const half = MARK_RADIUS * Math.sqrt(1 - share ** 2);
    return `<line x1="${String(at.x - half)}" y1="${y}" x2="${String(at.x + half)}" y2="${y}" stroke="${INK}" stroke-width="4"/>`;
  });

  return `${drawDisc({ at, fill: "#ffffff", line: INK, width: 4 })}${stripes.join("")}`;
}

const DRAW_MARK: Record<MapMark, (at: Point) => string> = {
  dot: (at) => drawDisc({ at, fill: INK, line: "#ffffff", width: 4 }),
  ring: (at) => drawDisc({ at, fill: "#ffffff", line: INK, width: 7 }),
  star: drawStar,
  stripedDisc: drawStripes,
};

export function drawMark({ at, mark }: { at: Point; mark: MapMark }): string {
  return DRAW_MARK[mark](at);
}

function isMark(sample: LegendPlace["sample"]): sample is MapMark {
  return MAP_MARKS.some((mark) => mark === sample);
}

export function lineStyle({ dashed }: { dashed: boolean }): string {
  return `fill="none" stroke="${INK}" stroke-width="${String(LINE_WIDTH)}" stroke-linecap="round" stroke-linejoin="round"${dashed ? ` stroke-dasharray="${DASHES}"` : ""}`;
}

export function drawArrowhead({ from, size, tip }: { from: Point; size: number; tip: Point }) {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);

  const corner = (side: number) => ({
    x: tip.x - size * Math.cos(angle) + (side * size * Math.sin(angle)) / 2,
    y: tip.y - size * Math.sin(angle) - (side * size * Math.cos(angle)) / 2,
  });

  const points = [tip, corner(1), corner(-1)].map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`);
  return `<polygon points="${points.join(" ")}" fill="${INK}"/>`;
}

function measureLabel({
  align,
  canvas,
  style,
  text,
}: Pick<PlacedLabel, "align" | "style" | "text"> & { canvas: Size }): Promise<PlacedLabel> {
  return placeLabel({
    canvas,
    label: {
      align,
      color: "dark",
      pointTo: null,
      size: "small",
      style,
      text,
      weight: "bold",
      x: align === "left" ? 0 : canvas.width / 2,
      y: canvas.height / 2,
    },
  });
}

function drawSample({
  at,
  fill,
  sample,
}: {
  at: Point;
  fill: string;
  sample: LegendPlace["sample"];
}): string {
  if (isMark(sample)) {
    return drawMark({ at, mark: sample });
  }

  const { height, width, x, y } = boxAround({
    at,
    size: { height: LEGEND.swatch, width: LEGEND.sample },
  });

  if (sample === "area") {
    return `<rect x="${String(x)}" y="${String(y)}" width="${String(width)}" height="${String(height)}" rx="8" fill="${fill}" stroke="${BORDER.color}" stroke-width="2"/>`;
  }

  const style =
    sample === "border"
      ? `stroke="${BORDER.color}" stroke-width="${String(BORDER.width * 2)}" stroke-linecap="round"`
      : lineStyle({ dashed: sample === "dashedLine" });

  return `<line x1="${String(x)}" y1="${String(at.y)}" x2="${String(x + width)}" y2="${String(at.y)}" ${style}/>`;
}

export type Furniture = { box: Box; labels: PlacedLabel[]; shapes: string };

/** The panel saying what colors and marks stand for, in the corner that hides the least. */
export async function placeLegend({
  blocked,
  canvas,
  covered,
  entries,
  fillOf,
}: {
  blocked: readonly Box[];
  canvas: Size;
  covered: MapRoom;
  entries: readonly { place: LegendPlace; text: string }[];
  fillOf: (color: LegendPlace["color"]) => string;
}): Promise<Furniture> {
  const texts = await Promise.all(
    entries.map(async ({ text }) => {
      const shapes = await Promise.all(
        breakText(text).map((lines) =>
          safeAsync(() => measureLabel({ align: "left", canvas, style: "plain", text: lines })),
        ),
      );

      const drawn = shapes.flatMap(({ data }) => data ?? []);
      const narrow = drawn.find(({ box }) => box.width <= canvas.width * LEGEND.widest);

      return (
        narrow ?? drawn.at(-1) ?? measureLabel({ align: "left", canvas, style: "plain", text })
      );
    }),
  );

  const heights = texts.map(({ box }) => box.height + LEGEND.row);

  const tops = heights.map((_, index) =>
    heights.slice(0, index).reduce((sum, row) => sum + row, 0),
  );

  const size = {
    height: heights.reduce((sum, row) => sum + row, 0) + LEGEND.padding * 2 - LEGEND.row,
    width:
      LEGEND.padding * 2 +
      LEGEND.sample +
      LEGEND.gap +
      Math.max(...texts.map(({ box }) => box.width)),
  };

  const corners = CORNERS.map((corner) => cornerBox({ canvas, corner, size })).toSorted(
    (a, b) => covered(a) - covered(b),
  );

  const { x, y } =
    corners.find((box) => isClear({ blocked, box })) ??
    cornerBox({ canvas, corner: "bottomLeft", size });

  const rowAt = (index: number) =>
    y + LEGEND.padding + (tops[index] ?? 0) + (texts[index]?.box.height ?? 0) / 2;

  const samples = entries.map(({ place }, index) =>
    drawSample({
      at: { x: x + LEGEND.padding + LEGEND.sample / 2, y: rowAt(index) },
      fill: fillOf(place.color),
      sample: place.sample,
    }),
  );

  return {
    box: { ...size, x, y },
    labels: texts.map((label, index) =>
      moveLabel({
        at: {
          x: x + LEGEND.padding + LEGEND.sample + LEGEND.gap + label.box.width / 2,
          y: rowAt(index),
        },
        label,
      }),
    ),
    shapes: `<rect x="${String(x)}" y="${String(y)}" width="${String(size.width)}" height="${String(size.height)}" rx="28" fill="#ffffff" stroke="${PANEL_BORDER}" stroke-width="3"/>${samples.join("")}`,
  };
}

const EDGE = { from: 0.2, step: 0.1, steps: 7 } as const;

const OUTWARD: Record<EdgePlace["side"], Point> = {
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
};

export async function placeDirection({
  blocked,
  canvas,
  covered,
  side,
  text,
}: {
  blocked: readonly Box[];
  canvas: Size;
  covered: MapRoom;
  side: EdgePlace["side"];
  text: string;
}): Promise<Furniture> {
  const label = await measureLabel({ align: "center", canvas, style: "pill", text });
  const out = OUTWARD[side];
  const isAcross = out.x === 0;
  const half = { x: label.box.width / 2, y: label.box.height / 2 };

  const shares = Array.from(
    { length: EDGE.steps },
    (_, index) => EDGE.from + index * EDGE.step,
  ).toSorted((a, b) => Math.abs(a - 1 / 2) - Math.abs(b - 1 / 2));

  const inset = MARGIN + COMPASS.arrow + COMPASS.gap;

  const spots = shares.map((share) => ({
    x: isAcross
      ? canvas.width * share
      : canvas.width / 2 + out.x * (canvas.width / 2 - inset - half.x),
    y: isAcross
      ? canvas.height / 2 + out.y * (canvas.height / 2 - inset - half.y)
      : canvas.height * share,
  }));

  const clear = spots
    .filter((at) => isClear({ blocked, box: boxAround({ at, size: label.box }) }))
    .toSorted(
      (a, b) =>
        covered(boxAround({ at: a, size: label.box })) -
        covered(boxAround({ at: b, size: label.box })),
    );

  const at = clear[0] ?? spots[0] ?? { x: canvas.width / 2, y: canvas.height / 2 };

  const base = {
    x: at.x + out.x * (half.x + COMPASS.gap),
    y: at.y + out.y * (half.y + COMPASS.gap),
  };

  const tip = { x: base.x + out.x * COMPASS.arrow, y: base.y + out.y * COMPASS.arrow };
  const placed = moveLabel({ at, label });

  return {
    box: placed.box,
    labels: [placed],
    shapes: drawArrowhead({ from: base, size: COMPASS.arrow, tip }),
  };
}
