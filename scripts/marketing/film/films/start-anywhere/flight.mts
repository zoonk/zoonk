/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The one camera move, from the first dot to the last. */
import { type Moment } from "../../stage.mts";
import { type Key, clamp, lean, mix, ramp } from "../../start-anywhere/camera.mts";
import { BEATS } from "./beats.mts";
import { DOT, HOMES, STOP, WINDOW, cutOf } from "./frame.mts";
import { EDGE, STARS } from "./map.mts";
import { along, stops } from "./path.mts";

const linear = (part: number) => part;

/** The camera follows the red line's head, a little ahead of it and never jerking. */
function follow(now: Moment): Key[] {
  const places = stops(now);
  const [from, to] = [BEATS.path - 0.5, BEATS.path + 7];
  const steps = Math.round((to - from) * 4);

  return Array.from({ length: steps + 1 }, (_, index) => {
    const at = from + index / 4;
    const reach = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
    const heads = reach.map((off) => along(places, clamp(at + off + 0.2 - BEATS.path, 0, 6)));
    const near = ramp(at, BEATS.path + 4.4, BEATS.path + 6.6);

    return {
      at,
      ease: linear,
      spot: now.pick([960, 560], [mix(420, 540, near), mix(820, 760, near)] as const),
      x: heads.reduce((sum, { x }) => sum + x, 0) / heads.length,
      y: heads.reduce((sum, { y }) => sum + y, 0) / heads.length,
      zoom: now.pick(0.0135, 0.0098) * mix(1, 1.18, near),
    };
  });
}

/** Out of one lesson, a look at the sky with both stars in it, and into the next. */
function hop(now: Moment, from: "scale" | "talk", to: "exam" | "talk"): Key[] {
  const { lit, land, close, leave } = BEATS[to];
  const [start, end] = [HOMES[from], HOMES[to]];
  const zoom = now.pick(0.0078, 0.0068);
  const between = { x: mix(start.x, end.x, 0.72), y: mix(start.y, end.y, 0.72) };
  const middle = now.pick<readonly [number, number]>([1000, 470], [540, 760]);
  const lens = [WINDOW[cutOf(now)].x, WINDOW[cutOf(now)].y] as const;

  return [
    { at: lit, ease: lean(1.6, 2.2), spot: middle, zoom, ...between },
    { at: leave, ease: linear, spot: middle, zoom: zoom * 1.05, ...between },
    { at: land, ease: lean(1.8, 2), spot: lens, zoom: 1, ...end },
    { at: close - 0.2, ease: linear, spot: lens, zoom: 1.04, ...end },
  ];
}

const cameras = new Map<string, Key[]>();

export function camera(now: Moment): Key[] {
  const { height, lang, pick, width } = now;
  const cut = cutOf(now);
  const known = cameras.get(cut + lang);

  if (known) {
    return known;
  }

  const heart = [width / 2, pick(height / 2, 740)] as const;
  const first = { spot: [DOT[cut].x, DOT[cut].y] as const, ...STARS.first };
  const lens = [WINDOW[cut].x, WINDOW[cut].y] as const;
  const sky = pick(0.0047, 0.0042);
  const last = stops(now).at(-1) ?? STARS.first;
  const end = STOP[cut][lang];

  const keys: Key[] = [
    { ...first, at: 0, zoom: 1.24 },
    { ...first, at: BEATS.out, ease: linear, zoom: 1.12 },
    { ...STARS.first, at: BEATS.sky, ease: lean(1.9, 1.5), spot: heart, zoom: sky },
    // It drifts while the line is read, so near stars slide over far ones.
    {
      at: BEATS.goal,
      ease: linear,
      spot: heart,
      x: pick(30_000, 9000),
      y: pick(-8000, -26_000),
      zoom: sky * 0.9,
    },
    ...follow(now),
    {
      at: BEATS.plan + 1.4,
      spot: pick([992, 372], [140, 330]),
      ...last,
      zoom: pick(0.0038, 0.0034),
    },
    {
      at: BEATS.start,
      ease: linear,
      spot: pick([992, 372], [140, 330]),
      ...last,
      zoom: pick(0.0039, 0.00347),
    },
    { ...STARS.first, at: BEATS.scale.land, ease: lean(1.5, 2.2), spot: lens, zoom: 1 },
    { ...STARS.first, at: BEATS.scale.close - 0.2, ease: linear, spot: lens, zoom: 1.04 },
    ...hop(now, "scale", "talk"),
    ...hop(now, "talk", "exam"),
    {
      ...STARS.first,
      at: BEATS.end - 0.4,
      ease: lean(1.5, 1.7),
      spot: [end.x, end.y],
      zoom: pick(19, 17) / EDGE,
    },
  ];

  cameras.set(cut + lang, keys);
  return keys;
}
