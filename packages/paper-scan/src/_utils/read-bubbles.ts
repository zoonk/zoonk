import { type GrayImage } from "../gray-image.ts";
import { BUBBLE_RADIUS, type SheetPage } from "../layout-sheet.ts";
import { type AlignedRow } from "./align-rows.ts";
import { type Point, sampleAt } from "./image.ts";
import { type PageMap, type Spot, placeIn } from "./page-map.ts";

type ReadBubble = {
  /** From 0, clean paper, to 1, solid ink. The printed letter doesn't count. */
  darkness: number;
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

/** How dark a mark must be next to the sheet's usual one, since some children barely press. */
const FILLED_SHARE = 0.55;
const MAX_FILLED = 0.24;
/** What an eraser leaves, next to the mark that replaced it. */
const ERASED_SHARE = 0.5;
/** A second mark by the same hand is nearly as dark as the first, stain or not. */
const SECOND_SHARE = 0.6;
/** A mark can leave its circle a little. What's nearly as dark outside as in is a stain. */
const MAX_OUTSIDE = 0.6;
/** Clean paper isn't even either. A mark any darker than its unevenness is never called empty. */
const NOISE_TIMES = 3;
const MIN_EMPTY = 0.02;
const MAX_EMPTY = 0.07;
/** On a sheet marked more faintly than this, a row is blank only when it's far cleaner than a mark. */
const CLEAR_TIMES = 3;
const BLANK_SHARE = 0.25;
/**
 * With nothing on the sheet darker than this, nobody wrote on it. The faintest hand's darkest mark is half
 * as dark again, and clean paper stays under it in every photo of the bench.
 */
const UNTOUCHED = 0.04;
/** Dark paper around a bubble can hide a faint mark inside it. */
const MAX_AROUND_BLANK = 0.04;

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

  const looks = aligned.map(({ spots }) => spots.map((spot) => look({ image, inkShare, spot })));

  // Where a whole row can't be seen, its column may be lined up one row off.
  const hiddenColumns = new Set(
    aligned
      .filter((_, row) => looks[row]!.every((bubble) => bubble.isHidden))
      .map((row) => row.column),
  );

  const rows = page.bubbles.map(({ number }, row) => ({
    isLost: aligned[row]!.isLost || hiddenColumns.has(aligned[row]!.column),
    number,
    seen: looks[row]!,
  }));

  const marks = withoutLetters(rows.map((row) => row.seen.map((bubble) => bubble.darkness)));
  const everything = withoutLetters(rows.map((row) => row.seen.map((bubble) => bubble.seen)));
  const { blank, empty, filled } = limitsFor(marks);

  return rows.map(({ isLost, number, seen }, row) => {
    const darkest = Math.max(...marks[row]!);
    const darkestSeen = Math.max(...everything[row]!);

    // What's taken for a stain can hide a light mark beside it. So it only explains a bubble away
    // next to a clear answer that's far darker, and never makes a row blank.
    const isEmpty = (darkness: number, all: number) =>
      darkest >= filled
        ? darkness < Math.max(empty, Math.min(darkest * ERASED_SHARE, filled)) &&
          all < darkestSeen * SECOND_SHARE
        : darkness <= blank && all <= blank && all - darkness <= MAX_AROUND_BLANK;

    const bubbles = seen.map(({ isHidden, isMarkedAround, place }, choice): ReadBubble => {
      const darkness = marks[row]![choice]!;
      const all = everything[row]![choice]!;

      if (isLost || isHidden || isMarkedAround) {
        return { darkness, place, state: "doubtful" };
      }

      if (darkness >= filled) {
        const runsOn = all - darkness > darkness * MAX_OUTSIDE;

        return { darkness, place, state: runsOn ? "doubtful" : "filled" };
      }

      return { darkness, place, state: isEmpty(darkness, all) ? "empty" : "doubtful" };
    });

    const marked = bubbles.flatMap((bubble, choice) => (bubble.state === "filled" ? [choice] : []));

    const isDoubtful = marked.length > 1 || bubbles.some((bubble) => bubble.state === "doubtful");

    return { answer: isDoubtful ? null : (marked[0] ?? null), bubbles, isDoubtful, number };
  });
}

function limitsFor(levels: number[][]) {
  const sorted = levels.flat().toSorted((a, b) => a - b);

  if (sorted.at(-1)! <= UNTOUCHED) {
    return { blank: UNTOUCHED, empty: UNTOUCHED, filled: UNTOUCHED * 1.5 };
  }

  const at = (place: number) => sorted[Math.floor(sorted.length * place)]!;

  // At least half the bubbles are empty, since a question has two or more.
  const noise = at(0.4) - at(0.05);
  const empty = Math.min(Math.max(noise * NOISE_TIMES, MIN_EMPTY), MAX_EMPTY);
  const marks = levels.map((row) => Math.max(...row)).filter((darkest) => darkest > empty);
  const usual = marks.length > 0 ? median(marks) : 0;
  const lightest = marks.toSorted((a, b) => a - b)[Math.floor(marks.length * 0.1)] ?? 0;

  return {
    blank: usual > empty * CLEAR_TIMES ? empty : Math.min(lightest * BLANK_SHARE, empty),
    empty,
    filled: Math.max(Math.min(usual * FILLED_SHARE, MAX_FILLED), empty * 1.5),
  };
}

const LETTER_SPREAD = 0.03;

/**
 * Most bubbles are empty, so a letter's low readings are the letter alone. Letters are about as dark
 * as each other, which holds even when a student marked one of them in every row.
 */
function withoutLetters(rows: number[][]) {
  const choices = Math.max(...rows.map((row) => row.length));

  const low = Array.from({ length: choices }, (_, choice) => {
    const seen = rows.flatMap((row) => row[choice] ?? []).toSorted((a, b) => a - b);

    return seen[Math.floor(seen.length * 0.25)]!;
  });

  const lightest = Math.min(...low);

  return rows.map((row) =>
    row.map((value, choice) => value - Math.min(low[choice]!, lightest + LETTER_SPREAD)),
  );
}

function median(values: number[]) {
  return values.toSorted((a, b) => a - b)[values.length >> 1]!;
}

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
  const outside = around.map((value) => darkness(value));
  const line = LINE.map((point) => darkness(brightness(point)));

  return {
    // A stain or a neighbor's long tick runs on outside the circle, and a mark mostly doesn't.
    darkness: mean(inside) - mean(outside),
    isHidden: share(line, MIN_LINE_DARKNESS) < MIN_LINE_SHARE,
    isMarkedAround: share(outside, AROUND_DARKNESS) > MAX_AROUND_SHARE,
    place: spot.middle,
    seen: mean(inside),
  };
}

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function share(values: number[], limit: number) {
  return values.filter((value) => value > limit).length / values.length;
}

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
