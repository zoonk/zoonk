/**
 * How many places the road shows on each side of its center, by its own width, so the server draws
 * it right before any script runs. Widths are in the road's own `em`: what ends the road takes about 6 and
 * a place at least 3.5, 4 on a wide road. Tailwind only finds whole class names.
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
  em84: "hidden @min-[84em]/road:grid",
  em92: "hidden @min-[92em]/road:grid",
} as const;

const ALWAYS = "grid";
const WIDE = [FROM.em44, FROM.em52, FROM.em60, FROM.em68, FROM.em76, FROM.em84];

const PLACES = {
  center: {
    ahead: [ALWAYS, FROM.em26, FROM.em33, ...WIDE, FROM.em92],
    behind: [ALWAYS, ALWAYS, FROM.em26, FROM.em33, ...WIDE],
  },
  fifths: {
    ahead: [ALWAYS, FROM.em21, FROM.em28, ...WIDE, FROM.em92],
    behind: [ALWAYS, FROM.em21, FROM.em34, FROM.em40, ...WIDE],
  },
};

export type RoadCenter = keyof typeof PLACES;

const WIDE_COUNT_CLASS =
  "@min-[44em]/road:[--road-ahead:4] @min-[52em]/road:[--road-ahead:5] @min-[60em]/road:[--road-ahead:6] @min-[68em]/road:[--road-ahead:7] @min-[76em]/road:[--road-ahead:8] @min-[84em]/road:[--road-ahead:9] @min-[92em]/road:[--road-ahead:10]";

/** `fifths` puts the center at two fifths of a phone's width; a wide road is centered either way. */
export const ROAD_CENTER_CLASS = {
  center: `[--road-center:50cqw] [--road-ahead:1] @min-[26em]/road:[--road-ahead:2] @min-[33em]/road:[--road-ahead:3] ${WIDE_COUNT_CLASS}`,
  fifths: `[--road-center:42cqw] @min-[40em]/road:[--road-center:50cqw] [--road-ahead:1] @min-[21.5em]/road:[--road-ahead:2] @min-[28.5em]/road:[--road-ahead:3] ${WIDE_COUNT_CLASS}`,
} as const satisfies Record<RoadCenter, string>;

/** The dots stand for places with no room, so they leave where the last one has it. */
const DOTS_CLASS: Readonly<Record<string, string>> = {
  [ALWAYS]: "hidden",
  [FROM.em21]: "flex @min-[21.5em]/road:hidden",
  [FROM.em26]: "flex @min-[26em]/road:hidden",
  [FROM.em28]: "flex @min-[28.5em]/road:hidden",
  [FROM.em33]: "flex @min-[33em]/road:hidden",
  [FROM.em44]: "flex @min-[44em]/road:hidden",
  [FROM.em52]: "flex @min-[52em]/road:hidden",
  [FROM.em60]: "flex @min-[60em]/road:hidden",
  [FROM.em68]: "flex @min-[68em]/road:hidden",
  [FROM.em76]: "flex @min-[76em]/road:hidden",
  [FROM.em84]: "flex @min-[84em]/road:hidden",
  [FROM.em92]: "flex @min-[92em]/road:hidden",
};

/** The class that shows a place where there's room for it, or null when no road is that wide. */
export function getPlaceClass({
  center,
  offset,
}: {
  center: RoadCenter;
  offset: number;
}): string | null {
  if (offset === 0) {
    return ALWAYS;
  }

  const { ahead, behind } = PLACES[center];
  return (offset > 0 ? ahead : behind)[Math.abs(offset) - 1] ?? null;
}

/** `flag` is its place, or null when the plan runs on past the stages sent. */
export function getDotsClass({
  center,
  flag,
}: {
  center: RoadCenter;
  flag: number | null;
}): string {
  const last = flag === null ? null : getPlaceClass({ center, offset: flag - 1 });
  return (last && DOTS_CLASS[last]) ?? "flex";
}
