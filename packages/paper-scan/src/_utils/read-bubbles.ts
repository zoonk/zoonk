import { type GrayImage } from "../gray-image.ts";
import { BUBBLE_RADIUS, type SheetPage } from "../layout-sheet.ts";
import { type AlignedRow } from "./align-rows.ts";
import { type Point, sampleAt } from "./image.ts";
import { type PageMap, type Spot, placeIn } from "./page-map.ts";

type ReadBubble = {
  /** From 0, clean paper, to 1, solid ink. The printed letter doesn't count. */
  darkness: number;
  /** Its middle in the picture. */
  place: Point;
  state: "doubtful" | "empty" | "filled";
};

export type ReadQuestion = {
  /** The one filled choice, counted from 0. Null when it's blank or a person has to look. */
  answer: number | null;
  bubbles: ReadBubble[];
  isDoubtful: boolean;
  number: number;
};

/** Darkness of the marks a sheet's own student makes, for one who barely presses. */
const MIN_USUAL = 0.1;
const FILLED_SHARE = 0.45;
const MAX_FILLED = 0.24;
const EMPTY_SHARE = 0.18;
const MAX_EMPTY = 0.07;
const MIN_EMPTY = 0.035;
/** What an eraser leaves, next to the mark that replaced it. */
const ERASED_SHARE = 0.4;
export function readBubbles({
  image,
  page,
  rows: aligned,
  toPicture,
}: {
  image: GrayImage;
  page: SheetPage;
  rows: readonly AlignedRow[];
  toPicture: PageMap;
}): ReadQuestion[] {
  const inkShare = readInkShare({ image, page, toPicture });

  const rows = page.bubbles.map(({ number }, row) => ({
    isLost: aligned[row]!.isLost,
    number,
    seen: aligned[row]!.spots.map((spot) => look({ image, inkShare, spot })),
  }));

  const letters = letterDarkness(rows.map((row) => row.seen.map((bubble) => bubble.darkness)));

  const levels = rows.map((row) =>
    row.seen.map((bubble, choice) => Math.max(bubble.darkness - letters[choice]!, 0)),
  );

  const { empty, filled } = limitsFor(levels);

  return rows.map(({ isLost, number, seen }, row) => {
    const darkest = Math.max(...levels[row]!);

    const bubbles = seen.map(({ isUnclear, place }, choice): ReadBubble => {
      const darkness = levels[row]![choice]!;
      const isErased = darkest >= filled && darkness < Math.min(darkest * ERASED_SHARE, filled);

      if (isLost || isUnclear) {
        return { darkness, place, state: "doubtful" };
      }

      if (darkness >= filled) {
        return { darkness, place, state: "filled" };
      }

      return { darkness, place, state: darkness <= empty || isErased ? "empty" : "doubtful" };
    });

    const marked = bubbles.flatMap((bubble, choice) => (bubble.state === "filled" ? [choice] : []));
    const isDoubtful = marked.length > 1 || bubbles.some((bubble) => bubble.state === "doubtful");

    return { answer: isDoubtful ? null : (marked[0] ?? null), bubbles, isDoubtful, number };
  });
}

function limitsFor(levels: number[][]) {
  const marks = levels.map((row) => Math.max(...row)).filter((darkest) => darkest >= MIN_USUAL);
  const usual = marks.length > 0 ? median(marks) : 1;

  return {
    empty: Math.min(Math.max(usual * EMPTY_SHARE, MIN_EMPTY), MAX_EMPTY),
    filled: Math.min(usual * FILLED_SHARE, MAX_FILLED),
  };
}

const MAX_LETTER = 0.12;

/** Most bubbles are empty, so a letter's low readings are the letter alone. */
function letterDarkness(rows: number[][]) {
  const choices = Math.max(...rows.map((row) => row.length));

  return Array.from({ length: choices }, (_, choice) => {
    const seen = rows.flatMap((row) => row[choice] ?? []).toSorted((a, b) => a - b);

    return Math.min(seen[Math.floor(seen.length * 0.3)]!, MAX_LETTER);
  });
}

function median(values: number[]) {
  return values.toSorted((a, b) => a - b)[values.length >> 1]!;
}

/** Points inside the circle, evenly spread and clear of its line. */
const INSIDE: Point[] = grid(BUBBLE_RADIUS * 0.78);
const LINE = ring(BUBBLE_RADIUS);
const OUTSIDE_NEAR = ring(BUBBLE_RADIUS + 0.75);
const OUTSIDE_FAR = ring(BUBBLE_RADIUS + 1.15);

function grid(radius: number): Point[] {
  const steps = 4;

  return Array.from({ length: (2 * steps + 1) ** 2 }, (_, at) => ({
    x: (((at % (2 * steps + 1)) - steps) / steps) * radius,
    y: ((Math.floor(at / (2 * steps + 1)) - steps) / steps) * radius,
  })).filter(({ x, y }) => Math.hypot(x, y) <= radius);
}

function ring(radius: number): Point[] {
  const count = 16;

  return Array.from({ length: count }, (_, i) => ({
    x: Math.cos((2 * Math.PI * i) / count) * radius,
    y: Math.sin((2 * Math.PI * i) / count) * radius,
  }));
}

/** A circle drawn around a bubble, or a mark that missed it, asks for a person. */
const AROUND_DARKNESS = 0.3;
const MAX_AROUND_SHARE = 0.4;

/** Most of a bubble's own line must show, or it's hidden, folded or somewhere else. */
const MIN_LINE_SHARE = 0.7;
const MIN_LINE_DARKNESS = 0.12;

function look({ image, inkShare, spot }: { image: GrayImage; inkShare: number; spot: Spot }) {
  const brightness = ({ x, y }: Point) => {
    const point = placeIn(spot, x, y);

    return sampleAt(image, point.x, point.y);
  };

  const around = [...OUTSIDE_NEAR, ...OUTSIDE_FAR].map((point) => brightness(point));
  const sorted = around.toSorted((a, b) => a - b);
  const paper = sorted[Math.floor(sorted.length * 0.7)]!;
  const reach = Math.max(paper * (1 - inkShare), 1);
  const darkness = (value: number) => Math.min(Math.max((paper - value) / reach, 0), 1);
  const inside = INSIDE.map((point) => darkness(brightness(point)));
  const line = LINE.map((point) => darkness(brightness(point)));

  return {
    darkness: inside.reduce((sum, value) => sum + value, 0) / inside.length,
    isUnclear:
      line.filter((value) => value > MIN_LINE_DARKNESS).length < line.length * MIN_LINE_SHARE ||
      around.filter((value) => darkness(value) > AROUND_DARKNESS).length >
        around.length * MAX_AROUND_SHARE,
    place: spot.middle,
  };
}

/** Printed black next to paper, as a share, from the frames of the corner marks. */
function readInkShare({
  image,
  page,
  toPicture,
}: {
  image: GrayImage;
  page: SheetPage;
  toPicture: PageMap;
}) {
  const shares = page.corners.map(({ height, width, x, y }) => {
    const brightness = (across: number, down: number) => {
      const point = toPicture(x + across * width, y + down * height);

      return sampleAt(image, point.x, point.y);
    };

    const spots = [0.2, 0.35, 0.5, 0.65, 0.8];
    const frame = spots.flatMap((spot) => [brightness(spot, 1 / 12), brightness(spot, 11 / 12)]);
    const paper = spots.flatMap((spot) => [brightness(spot, -0.09), brightness(spot, 1.09)]);

    return median(frame) / Math.max(median(paper), 1);
  });

  return Math.min(median(shares), 0.7);
}
