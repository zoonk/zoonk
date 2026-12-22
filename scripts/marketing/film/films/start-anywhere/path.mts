/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The red path from the first question to the goal: where it goes, how far it has got and how it's drawn. */
import { type Moment } from "../../stage.mts";
import { type View, clamp, mix, project, ramp } from "../../start-anywhere/camera.mts";
import { CREAM, RED, fix, label } from "../../start-anywhere/sky.mts";
import { BEATS } from "./beats.mts";
import { type Place, at } from "./map.mts";
import { PATH } from "./words.mts";

/** The zoom where the fifth stop's name changes sides. */
const SWAP = 0.0085;

const STOPS = {
  tall: [at(0, 0), at(17, -34), at(-8, -68), at(17, -104), at(-7, -142), at(16, -178), at(5, -230)],
  wide: [at(0, 0), at(36, -28), at(72, -8), at(106, -44), at(142, -24), at(172, -62), at(218, -92)],
};

export const stops = ({ pick }: Moment) => pick(STOPS.wide, STOPS.tall);

/** How far along the path the red line has drawn itself, as stops passed. It rests a little on each. */
function reached(beat: number) {
  const gone = clamp(beat - BEATS.path, 0, 6);
  const [whole, part] = [Math.floor(gone), gone % 1];
  return beat < BEATS.path ? -1 : whole + clamp((part - 0.12) / 0.88) ** 1.6;
}

export function along(places: readonly Place[], gone: number): Place {
  const index = clamp(Math.floor(gone), 0, places.length - 2);
  const [from, to] = [places[index], places[index + 1]];
  const part = clamp(gone - index);

  return from && to ? { x: mix(from.x, to.x, part), y: mix(from.y, to.y, part) } : { x: 0, y: 0 };
}

/** The learner's path: a red line, a ring at each stop as it's reached, and its name. */
export function path(now: Moment, view: View, { named }: { named: number }) {
  const { beat, lang, pick } = now;
  const gone = reached(beat);

  if (gone < 0) {
    return "";
  }

  const places = stops(now);
  const head = along(places, gone);
  const size = clamp(view.zoom * 900, 0.6, 1.25);

  const line = [...places.slice(0, Math.floor(gone) + 1), head]
    .map(({ x, y }) => project(view, x, y))
    // A line that leaves the frame by miles draws as nothing, so its far end stops nearby.
    .map(({ x, y }) => `${fix(clamp(x, -1e5, 1e5))} ${fix(clamp(y, -1e5, 1e5))}`)
    .join("L");

  const marks = places.slice(0, -1).map((place, index) => {
    const hit = beat - (BEATS.path + index);

    if (hit < 0 || view.zoom > 0.08) {
      return "";
    }

    const { x, y } = project(view, place.x, place.y);
    const big = 1 + 0.9 * Math.exp(-hit * 3.2);
    const wave = clamp(hit / 1.1);

    // Up close there's room below the fifth stop. From afar the goal's own name is there.
    const close = view.zoom > SWAP;
    const swap = index === 5 ? pick(clamp(Math.abs(view.zoom / SWAP - 1) * 8), 1) : 1;
    const fifth = close ? "start" : "end";

    const name = label(PATH[lang][index] ?? "", {
      anchor: pick(index === 5 ? fifth : "middle", "start"),
      color: CREAM,
      light:
        named *
        swap *
        ramp(hit, 0, 0.3) *
        clamp((0.022 - view.zoom) * 300) *
        clamp((view.zoom - 0.0026) * 2000),
      size: pick(40, 44) * clamp(size, 0.8, 1.1),
      weight: 700,
      x: x + pick(index === 5 ? { end: -12, start: 30 }[fifth] : 0, 40),
      // Above a peak and below a valley, so the line never crosses its own words.
      y: y + pick(index % 2 === 1 && !(index === 5 && close) ? -34 : 62, 15),
    });

    return `<circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(15 * size * big)}" fill="${CREAM}" stroke="${RED}" stroke-width="${fix(8 * size)}"/>${wave < 1 ? `<circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(20 + 90 * wave)}" fill="none" stroke="${RED}" stroke-width="${fix(5 * (1 - wave))}" opacity="${fix(1 - wave)}"/>` : ""}${name}`;
  });

  return `<path d="M${line}" fill="none" stroke="${RED}" stroke-width="${fix(20 * size)}" opacity=".22" stroke-linejoin="round" stroke-linecap="round"/><path d="M${line}" fill="none" stroke="${RED}" stroke-width="${fix(8 * size)}" stroke-linejoin="round" stroke-linecap="round"/>${marks.join("")}`;
}
