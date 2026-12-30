import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { FLAG_AT_END } from "./road-line";
import { DISC_SIZE, LARGE_DISC_SIZE } from "./road-marks";
import { type RoadPlaces } from "./road-places";
import { type RoadReach } from "./road-widths";

/** From here on the road has left the page's edge. */
const START_PLACES = 4;

const DOT_SIZES = ["0.4375em", "0.3125em", "0.25em"];

/** A road that shows only what's around the learner, wherever its plan starts and ends. */
export const ANYWHERE: RoadReach = { behind: null, flag: null };

/** The buddy that arrived stands before the flag, which is a place further on. */
export function getRoadReach({ buddy, flag, places, starts }: RoadPlaces): RoadReach {
  const first = places[0]?.offset ?? 0;

  return {
    behind: starts ? -first : null,
    flag: flag !== null && buddy?.on === "flag" ? flag + 1 : flag,
  };
}

/** The first stage stands on the edge of the page's column, by its own size. */
function getFirstPlace([first]: RoadPlaces["places"]): string {
  const isLarge = first?.offset === 0 || first?.stage.state === "now";
  const radius = (isLarge ? LARGE_DISC_SIZE : DISC_SIZE) / 2;

  return `(max(var(--road-gutter), (100cqw - 36rem) / 2) + ${radius}em)`;
}

/**
 * Where the road's own place is: in the middle, unless the road would then start after the page's
 * edge or end before the frame's. Early on the buddy walks away from the edge, then the road slides
 * under it, and near the end it walks up to a flag that stays.
 */
export function getRoadStyle({
  places: { buddy, places },
  reach: { behind, flag },
}: {
  places: RoadPlaces;
  reach: RoadReach;
}): CSSPropertiesWithVariables {
  const middle = "var(--road-middle)";
  const step = "var(--road-step)";
  const toFlag = buddy?.on === "flag" ? "var(--road-beside)" : `${flag} * ${step}`;
  const untilFlag = flag === null ? middle : `max(${middle}, ${FLAG_AT_END} - ${toFlag})`;
  const fromStart = `${getFirstPlace(places)} + ${behind} * ${step}`;

  return {
    "--road-center": behind === null ? untilFlag : `min(${untilFlag}, ${fromStart})`,
    "--road-step":
      "min(4.25em, calc((100cqw - var(--road-middle) - 5em - var(--road-gutter)) / var(--road-ahead)))",
  };
}

/** The road's first places, and the learner's larger one when it comes last, take the first dot's room. */
export function getDotSizes({
  places: { places },
  reach: { behind },
}: {
  places: RoadPlaces;
  reach: RoadReach;
}): readonly string[] {
  const hasLargeAhead = places.some(
    ({ closer, offset, stage }) => offset > 1 && (closer ?? stage).state === "now",
  );

  const isAtStart = behind !== null && behind < START_PLACES;
  return hasLargeAhead || isAtStart ? DOT_SIZES.slice(1) : DOT_SIZES;
}
