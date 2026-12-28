import { type DrawingBook, type DrawingShape } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { wordsWidth } from "./fit-words";
import {
  DAY,
  STILL_PLACE,
  TIDE_HOURS,
  type TidesWords,
  getTide,
  hourOfPlace,
  placeOfHour,
} from "./tides-hours";

const TURN = 2 * Math.PI;

/** The lesson keeps room for the Sun, which comes later in it. Here the Earth and the sea take that room. */
const SIZE = { height: 230, width: 329 };
const EARTH = { radius: 46, x: 186, y: 126 };
const MOON = { size: 40, x: 46 };
const SEA = { pulled: { x: 76, y: 52 }, still: { x: 65, y: 65 } };
const BEACH = { gap: 17, size: 32, touch: 48 };
const STAMP = { height: 34, right: 325, room: 30, size: 16, turn: -2, y: 22 };
const TEXT = { drop: 4, size: 13 };

const COLORS = [
  { day: "#cbfbf1ff", night: "#022f2eff" },
  { day: "#028a7fff", night: "#70e5d3ff" },
  { day: "#ffffffff", night: "#0a0a0bff" },
  { day: "#64646bff", night: "#8f8f99ff" },
  { day: "#121214ff", night: "#ebebedff" },
  { day: "#00675eff", night: "#70e5d3ff" },
];

const INK = { accent: 1, accentText: 5, paper: 2, quiet: 3, strong: 4, water: 0 };

type Sea = { x: number; y: number };

/** The beach starts at the side of the Moon and the Earth carries it around, under and up. */
function directionAt(hour: number) {
  const angle = (hour / DAY) * TURN;
  return { x: -Math.cos(angle), y: Math.sin(angle) };
}

function seaLevel(hour: number, sea: Sea): number {
  const { x, y } = directionAt(hour);
  return 1 / Math.hypot(x / sea.x, y / sea.y);
}

function pointAt(hour: number, radius: number) {
  const { x, y } = directionAt(hour);
  return { x: EARTH.x + x * radius, y: EARTH.y + y * radius };
}

const ROUND = 0.5523;

/** An ellipse as four curves, so still water bends into pulled water. */
function seaOutline({ x: rx, y: ry }: Sea): string {
  const { x, y } = EARTH;
  const [bendX, bendY] = [rx * ROUND, ry * ROUND];

  return [
    `M${x + rx} ${y}`,
    `C${x + rx} ${y + bendY} ${x + bendX} ${y + ry} ${x} ${y + ry}`,
    `C${x - bendX} ${y + ry} ${x - rx} ${y + bendY} ${x - rx} ${y}`,
    `C${x - rx} ${y - bendY} ${x - bendX} ${y - ry} ${x} ${y - ry}`,
    `C${x + bendX} ${y - ry} ${x + rx} ${y - bendY} ${x + rx} ${y}Z`,
  ].join("");
}

function toOutline(points: readonly { x: number; y: number }[]): string {
  return `M${points.map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}`;
}

function words({
  id,
  middle,
  text,
  x,
  y,
  ...look
}: {
  color: number;
  id: string;
  /** `x` is the words' middle instead of their start. */
  middle?: boolean;
  text: string;
  weight: number;
  x: number;
  y: number;
}): DrawingShape {
  const width = wordsWidth(text, TEXT.size);

  return {
    ...look,
    ...(middle && { anchor: "middle" }),
    id,
    kind: "text",
    size: TEXT.size,
    text,
    width,
    x: middle ? x - width / 2 : x,
    y,
  };
}

function stamp(tide: "high" | "low", text: string): DrawingShape[] {
  const room = wordsWidth(text, STAMP.size);
  const width = room + STAMP.room;
  const middle = { x: STAMP.right - width / 2, y: STAMP.y };
  const baseline = 6;

  return [
    {
      fill: INK.paper,
      height: STAMP.height,
      id: "tide/box",
      kind: "box",
      round: 8,
      stroke: tide === "high" ? INK.accent : INK.strong,
      strokeWidth: 3,
      turn: STAMP.turn,
      width,
      x: middle.x - width / 2,
      y: STAMP.y - STAMP.height / 2,
    },
    {
      anchor: "middle",
      color: tide === "high" ? INK.accentText : INK.strong,
      id: "tide/words",
      kind: "text",
      pivot: middle,
      size: STAMP.size,
      text,
      turn: STAMP.turn,
      weight: 700,
      width: room,
      x: middle.x - room / 2,
      y: STAMP.y + baseline,
    },
  ];
}

function drawHour({ hour, isPulled, say }: { hour: number; isPulled: boolean; say: TidesWords }): {
  shapes: DrawingShape[];
  spots: DrawingBook["pictures"][number]["spots"];
} {
  const sea = isPulled ? SEA.pulled : SEA.still;
  const level = seaLevel(hour, sea);
  const beach = pointAt(hour, level + BEACH.gap);
  const tide = isPulled ? getTide(hour) : null;

  return {
    shapes: [
      {
        fill: INK.water,
        id: "sea",
        kind: "path",
        outline: seaOutline(sea),
        stroke: INK.accent,
        strokeWidth: 2,
      },
      {
        fill: INK.paper,
        height: EARTH.radius * 2,
        id: "earth",
        kind: "box",
        round: EARTH.radius,
        stroke: INK.quiet,
        strokeWidth: 2,
        width: EARTH.radius * 2,
        x: EARTH.x - EARTH.radius,
        y: EARTH.y - EARTH.radius,
      },
      words({
        color: INK.quiet,
        id: "earth-name",
        middle: true,
        text: say.earth,
        weight: 400,
        x: EARTH.x,
        y: EARTH.y + TEXT.drop,
      }),
      ...(isPulled
        ? [
            {
              cap: "round" as const,
              id: "depth",
              kind: "path" as const,
              outline: toOutline([pointAt(hour, EARTH.radius), pointAt(hour, level)]),
              stroke: INK.accent,
              strokeWidth: 8,
            },
          ]
        : []),
      {
        height: BEACH.size,
        icon: "beach umbrella",
        id: "beach/umbrella",
        kind: "image",
        width: BEACH.size,
        x: beach.x - BEACH.size / 2,
        y: beach.y - BEACH.size / 2,
      },
      {
        height: MOON.size,
        icon: "round moon",
        id: "moon",
        kind: "image",
        width: MOON.size,
        x: MOON.x - MOON.size / 2,
        y: EARTH.y - MOON.size / 2,
      },
      words({
        color: INK.strong,
        id: "moon-name",
        middle: true,
        text: say.moon,
        weight: 600,
        x: MOON.x,
        y: EARTH.y + MOON.size - 2,
      }),
      { height: 22, icon: "beach umbrella", id: "key", kind: "image", width: 22, x: 4, y: 6 },
      words({ color: INK.strong, id: "key-name", text: say.beach, weight: 600, x: 31, y: 21 }),
      words({
        color: INK.quiet,
        id: "time",
        text: say.times[hour] ?? "",
        weight: 400,
        x: 31,
        y: 39,
      }),
      ...(tide ? stamp(tide, say[tide]) : []),
    ],
    spots: [
      {
        height: BEACH.touch,
        id: "beach",
        round: 0,
        width: BEACH.touch,
        x: beach.x - BEACH.touch / 2,
        y: beach.y - BEACH.touch / 2,
      },
    ],
  };
}

function sayHour(hour: number, say: TidesWords): string {
  const tide = getTide(hour);
  return [say.times[hour], tide && say[tide]].filter(Boolean).join(", ");
}

const icon = (name: string) => {
  const url = `/marketing/drawings/${name}.webp`;
  return { smallUrl: url, url };
};

/**
 * The drawing of a real lesson, "Why the tide rises and falls", in the visitor's words: the same
 * picture the lesson plays on, with a stop for every hour so the beach goes around the Earth.
 */
export function getTidesDrawing(say: TidesWords): LessonDrawing {
  const drawn = [
    drawHour({ hour: 0, isPulled: false, say }),
    ...TIDE_HOURS.map((hour) => drawHour({ hour, isPulled: true, say })),
  ];

  const shapes = drawn.flatMap((picture) => picture.shapes);

  const pictures = drawn.map(({ shapes: own, spots }, index) => {
    const first = drawn
      .slice(0, index)
      .reduce((count, picture) => count + picture.shapes.length, 0);

    return { shapes: own.map((_, place) => first + place), spots };
  });

  const around = {
    id: "beach",
    kind: "drag" as const,
    label: say.beach,
    stops: TIDE_HOURS.map((hour) => ({ label: sayHour(hour, say), to: placeOfHour(hour) })),
  };

  return {
    ...SIZE,
    colors: COLORS,
    icons: { "beach umbrella": icon("beach-umbrella"), "round moon": icon("round-moon") },
    id: "0199d000-0000-7000-8000-000000000003",
    pictures,
    places: pictures.map((_, place) => ({
      film: [],
      label:
        place === STILL_PLACE
          ? [say.moon, say.earth, say.beach].join(", ")
          : sayHour(hourOfPlace(place), say),
      moves: place === STILL_PLACE ? [] : [around],
      picture: place,
    })),
    shapes,
  };
}
