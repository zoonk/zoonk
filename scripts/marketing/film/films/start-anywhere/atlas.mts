/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** Everything behind the cards: paper, night, stars, pages, the red path and the black hole, back to front. */
import { type Moment } from "../../stage.mts";
import { type View, clamp, project, ramp, smooth } from "../../start-anywhere/camera.mts";
import { type Lens, eyeOf } from "../../start-anywhere/lens.mts";
import {
  CREAM,
  INK,
  IVORY,
  RED,
  comet,
  glow,
  hole,
  label,
  night,
  rings,
  stars,
} from "../../start-anywhere/sky.mts";
import { BEATS } from "./beats.mts";
import { HOMES } from "./frame.mts";
import { EDGE, FAR, HOLE_SIZE, STARS, constellations, discs, names } from "./map.mts";
import { path, stops } from "./path.mts";
import { BEACONS, PATH } from "./words.mts";

/** The black hole the path ends at, and its name. */
function goalStar(now: Moment, view: View, named: number) {
  const { beat, lang, pick } = now;
  const last = stops(now).at(-1) ?? STARS.first;
  const spot = project(view, last.x, last.y);
  const size = HOLE_SIZE * view.zoom;
  const arrived = ramp(beat, BEATS.path + 6, BEATS.path + 6.5);
  const left = 1 - ramp(beat, BEATS.start + 0.4, BEATS.start + 1);

  return `${hole(view, {
    beat,
    light: ramp(beat, BEATS.goal + 3, BEATS.path + 4),
    size: HOLE_SIZE,
    ...last,
  })}${label(PATH[lang].at(-1) ?? "", {
    anchor: "middle",
    color: CREAM,
    light: arrived * left * named,
    size: pick(76, 92) * clamp(view.zoom / 0.0135, 0.55, 1),
    weight: 700,
    x: spot.x,
    // On the vertical cut the path comes up from below, so the name goes above.
    y: spot.y + pick(size * 2.1 + 70, size * -2.1 - 30),
  })}`;
}

/** The other places to start: a star that lights up red with its name, before the camera goes to it. */
const beacons = (now: Moment, view: View) =>
  (["talk", "exam"] as const).map((name) => {
    const { beat, height, lang, pick, width } = now;
    const since = beat - BEATS[name].lit;

    if (since < 0 || beat > BEATS[name].open + 0.4) {
      return "";
    }

    const { x, y } = project(view, HOMES[name].x, HOMES[name].y);
    const size = pick(26, 28) * (1 + 1.2 * Math.exp(-since * 4));

    const light =
      ramp(since, -0.1, 0.25) * (1 - ramp(beat, BEATS[name].leave + 0.1, BEATS[name].leave + 0.6));

    const waves = [0, 0.5, 1]
      .map((late) => clamp((since - late) / 1.2))
      .filter((part) => part > 0 && part < 1)
      .map(
        (part) =>
          `<circle cx="${x}" cy="${y}" r="${size + 170 * part}" fill="none" stroke="${RED}" stroke-width="${8 * (1 - part)}" opacity="${1 - part}"/>`,
      );

    const low = y < height * 0.8;

    return `<circle cx="${x}" cy="${y}" r="${size * 3}" fill="${RED}" opacity="${0.35 * light}" filter="url(#soft)"/>${waves.join("")}<circle cx="${x}" cy="${y}" r="${size}" fill="${CREAM}" stroke="${RED}" stroke-width="12" opacity="${light}"/>${label(
      BEACONS[lang][name],
      {
        anchor: "middle",
        color: CREAM,
        light,
        size: pick(132, 124),
        weight: 700,
        x: clamp(x, width * 0.16, width * 0.84),
        y: y + (low ? pick(170, 170) : -90),
      },
    )}`;
  });

/** While the sky is read, something crosses it. */
const comets = ({ beat, height, width }: Moment) =>
  [
    { at: 12.9, from: [0.98, 0.08], to: [0.6, 0.42] },
    { at: 14.2, from: [0.3, 0.02], to: [0.03, 0.3] },
    { at: 15, from: [0.9, 0.5], to: [0.62, 0.72] },
  ].map(({ at, from: [left = 0, top = 0], to: [across = 0, down = 0] }) =>
    comet(beat, { at, from: [left * width, top * height], to: [across * width, down * height] }),
  );

/** `before` is the view a moment earlier: what moved since then leaves a streak. `bare` leaves the path's names out. */
export function atlas(
  now: Moment,
  { bare = false, before, lens, view }: { bare?: boolean; before: View; lens: Lens; view: View },
) {
  const { beat, pick } = now;
  const size = EDGE * view.zoom;
  const covers = size > Math.hypot(now.width, now.height) * 1.2;
  const red = beat > BEATS.exam.close ? 1 - smooth(clamp((size - 30) / 320)) : 0;
  const shown = beat < BEATS.goal ? ramp(beat, 1, 6.4) : 1;
  const calm = 1 - 0.72 * lens.open;
  const middle = project(view, 0, 0);
  const later = ramp(beat, BEATS.start + 1, BEATS.start + 1.8);

  const named = bare
    ? 0
    : 1 - Math.max(later, ramp(beat, BEATS.plan - 0.2, BEATS.plan + 0.6) * pick(0, 1));

  return [
    glow(now),
    `<rect width="${now.width}" height="${now.height}" fill="${IVORY}"/>`,
    covers ? "" : rings(view, { color: INK, light: 0.1, x: 0, y: 0 }),
    night(view, { edge: EDGE, red }),
    covers
      ? ""
      : `<clipPath id="edge"><circle cx="${middle.x}" cy="${middle.y}" r="${size}"/></clipPath>`,
    red >= 1
      ? ""
      : `<g ${covers ? "" : 'clip-path="url(#edge)"'} opacity="${1 - red}">${[
          rings(view, { color: CREAM, light: 0.085, x: 0, y: 0 }),
          stars(FAR, {
            beat,
            before,
            color: CREAM,
            light: clamp(size / 900),
            unit: pick(1, 1.15),
            view,
          }),
          ...comets(now),
          constellations(now, view),
          discs(view, shown * (1 - 0.8 * lens.open)),
          `<g opacity="${calm}">${path(now, view, { named })}</g>`,
          goalStar(now, view, named),
          names(now, view, { quiet: 1 - lens.open, shown }),
          ...beacons(now, view),
        ].join("")}</g>`,
    lens.open > 0
      ? `<circle cx="${eyeOf(lens).x}" cy="${eyeOf(lens).y}" r="${lens.radius * lens.open * lens.scale + 60}" fill="${IVORY}" opacity="${0.75 * lens.open}"/>`
      : "",
  ].join("");
}
