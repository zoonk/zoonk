/**
 * How many places the road shows on each side of its center, by its own width, so the server draws
 * it right before any script runs. Widths are in the road's own `em`: what ends the road takes about 6 and
 * a place at least 3.5, 4 on a wide road. Past the widest here the places spread out instead of growing
 * in number. Tailwind only finds whole class names.
 */
const FROM = {
  em21: "hidden @min-[21.5em]/road:grid",
  em26: "hidden @min-[26em]/road:grid",
  em28: "hidden @min-[28.5em]/road:grid",
  em33: "hidden @min-[33em]/road:grid",
  em34: "hidden @min-[34em]/road:grid",
  em40: "hidden @min-[40em]/road:grid",
  em44: "hidden @min-[44em]/road:grid",
  em52: "hidden @min-[52em]/road:grid",
  em60: "hidden @min-[60em]/road:grid",
  em68: "hidden @min-[68em]/road:grid",
  em76: "hidden @min-[76em]/road:grid",
  em88: "hidden @min-[88em]/road:grid",
  em96: "hidden @min-[96em]/road:grid",
} as const;

const ALWAYS = "grid";

/** Narrowest first, so of two widths a place fits from, the earlier here is the one to use. */
const WIDTHS: readonly string[] = [ALWAYS, ...Object.values(FROM)];

const WIDE = [FROM.em44, FROM.em52, FROM.em60, FROM.em68, FROM.em76, FROM.em88];

const PLACES = {
  center: {
    ahead: [ALWAYS, FROM.em26, FROM.em33, ...WIDE, FROM.em96],
    behind: [ALWAYS, ALWAYS, FROM.em26, FROM.em33, ...WIDE],
  },
  fifths: {
    ahead: [ALWAYS, FROM.em21, FROM.em28, ...WIDE, FROM.em96],
    behind: [ALWAYS, FROM.em21, FROM.em34, FROM.em40, ...WIDE],
  },
};

/** How many places fit from each width on, narrowest first. */
type Fits = readonly { places: number; width: string }[];

/** Counted from the plan's first place, where the road begins on the page's edge. */
const FROM_START: Fits = [
  { places: 5, width: ALWAYS },
  { places: 6, width: FROM.em28 },
  { places: 7, width: FROM.em34 },
  { places: 8, width: FROM.em40 },
  { places: 9, width: FROM.em44 },
  { places: 11, width: FROM.em52 },
  { places: 13, width: FROM.em60 },
  { places: 15, width: FROM.em68 },
  { places: 17, width: FROM.em76 },
  { places: 19, width: FROM.em88 },
  { places: 21, width: FROM.em96 },
];

/** Counted back from the flag, where the road ends on the frame's edge. */
const FROM_FLAG: Fits = [
  { places: 6, width: ALWAYS },
  { places: 7, width: FROM.em28 },
  { places: 8, width: FROM.em34 },
  { places: 9, width: FROM.em40 },
  { places: 11, width: FROM.em44 },
  { places: 13, width: FROM.em52 },
  { places: 15, width: FROM.em60 },
  { places: 17, width: FROM.em68 },
  { places: 18, width: FROM.em76 },
  { places: 20, width: FROM.em88 },
  { places: 22, width: FROM.em96 },
];

function findWidth(fits: Fits, place: number): string | undefined {
  return fits.find(({ places }) => place < places)?.width;
}

export type RoadCenter = keyof typeof PLACES;

/** The places before the one the road is on, and from it to the flag, when the plan's ends are known. */
export type RoadReach = { behind: number | null; flag: number | null };

const WIDE_COUNT_CLASS =
  "@min-[44em]/road:[--road-ahead:4] @min-[52em]/road:[--road-ahead:5] @min-[60em]/road:[--road-ahead:6] @min-[68em]/road:[--road-ahead:7] @min-[76em]/road:[--road-ahead:8] @min-[76em]/road:[--road-step-most:100cqw] @min-[88em]/road:[--road-ahead:9] @min-[96em]/road:[--road-ahead:10]";

/** `fifths` puts the middle at two fifths of a phone's width; a wide road is centered either way. */
export const ROAD_CENTER_CLASS = {
  center: `[--road-step-most:4.25em] [--road-middle:50cqw] [--road-ahead:1] @min-[26em]/road:[--road-ahead:2] @min-[33em]/road:[--road-ahead:3] ${WIDE_COUNT_CLASS}`,
  fifths: `[--road-step-most:4.25em] [--road-middle:42cqw] @min-[40em]/road:[--road-middle:50cqw] [--road-ahead:1] @min-[21.5em]/road:[--road-ahead:2] @min-[28.5em]/road:[--road-ahead:3] ${WIDE_COUNT_CLASS}`,
} as const satisfies Record<RoadCenter, string>;

/** The dots stand for places with no room, so they leave where the last one has it. */
const DOTS_CLASS: Readonly<Record<string, string>> = {
  [ALWAYS]: "hidden",
  [FROM.em21]: "flex @min-[21.5em]/road:hidden",
  [FROM.em26]: "flex @min-[26em]/road:hidden",
  [FROM.em28]: "flex @min-[28.5em]/road:hidden",
  [FROM.em33]: "flex @min-[33em]/road:hidden",
  [FROM.em34]: "flex @min-[34em]/road:hidden",
  [FROM.em40]: "flex @min-[40em]/road:hidden",
  [FROM.em44]: "flex @min-[44em]/road:hidden",
  [FROM.em52]: "flex @min-[52em]/road:hidden",
  [FROM.em60]: "flex @min-[60em]/road:hidden",
  [FROM.em68]: "flex @min-[68em]/road:hidden",
  [FROM.em76]: "flex @min-[76em]/road:hidden",
  [FROM.em88]: "flex @min-[88em]/road:hidden",
  [FROM.em96]: "flex @min-[96em]/road:hidden",
};

/** The class that shows a place where there's room for it, or null when no road is that wide. */
export function getPlaceClass({
  center,
  offset,
  reach: { behind, flag },
}: {
  center: RoadCenter;
  offset: number;
  reach: RoadReach;
}): string | null {
  if (offset === 0) {
    return ALWAYS;
  }

  const sides = PLACES[center];

  const fits =
    offset > 0
      ? [sides.ahead[offset - 1], behind !== null && findWidth(FROM_START, behind + offset)]
      : [sides.behind[-offset - 1], flag !== null && findWidth(FROM_FLAG, flag - offset)];

  return WIDTHS.find((width) => fits.includes(width)) ?? null;
}

/** `flag` is its place, or null when the plan runs on past the stages sent. */
export function getDotsClass({
  center,
  flag,
  reach,
}: {
  center: RoadCenter;
  flag: number | null;
  reach: RoadReach;
}): string {
  const last = flag === null ? null : getPlaceClass({ center, offset: flag - 1, reach });
  return (last && DOTS_CLASS[last]) ?? "flex";
}
