/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The map as an old star atlas: seeded stars, ivory discs, constellations and a black hole, in SVG. */
import { type View, clamp, mix, project, smooth } from "./camera.mts";
import { FIGURES, type FigureName } from "./figures.mts";

export const INK = "#14213d";
export const IVORY = "#f3efe2";
export const CREAM = "#f6eed8";
export const RED = "#e8401c";
const NIGHT = ["#122048", "#0a132e", "#050a18"] as const;

type Star = { hue: number; rise: number; size: number; x: number; y: number };

const LEAP = 48_271;
const TURN = 2_147_483_647;

/** The same sky every time: Lehmer's old recipe for numbers that look like luck. */
export function dice(seed: number) {
  let state = (seed * 7919) % TURN;

  return () => {
    state = (state * LEAP) % TURN;
    return state / TURN;
  };
}

export const fix = (value: number) => value.toFixed(1);

/** What makes a light glow. Every drawing that uses `#soft` needs it once. */
export const glow = ({ height, width }: { height: number; width: number }) =>
  `<filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><feGaussianBlur stdDeviation="7"/></filter>`;

/**
 * Stars around a place, as many at each distance as at the next, so there is always more to see
 * however far the camera pulls back. Those lifted off the map sweep past the lens.
 */
export function cloud(
  seed: number,
  count: number,
  { far, near, x = 0, y = 0 }: { far: number; near: number; x?: number; y?: number },
): Star[] {
  const roll = dice(seed);

  return Array.from({ length: count }, () => {
    const away = near * (far / near) ** (roll() ** 0.46);
    const angle = roll() * Math.PI * 2;
    // A band across the sky, thicker than the rest.
    const band = roll() < 0.42 ? (roll() + roll() - 1) * 0.34 - 0.42 : null;
    const heading = band === null ? angle : band + (roll() < 0.5 ? Math.PI : 0);

    return {
      hue: roll(),
      rise: away * mix(-0.9, 0.82, roll()),
      size: away * 0.0021 * (0.34 + 3 * roll() ** 7),
      x: x + Math.cos(heading) * away,
      y: y + Math.sin(heading) * away,
    };
  });
}

const SIZES = [1.1, 1.3, 1.6, 2.1, 3, 4.2, 6, 8.5];
const LIGHTS = [0.38, 0.66, 1];

/** From this size a streak has a head and a point, or it would look like a dash. */
const LARGE = 2;
const LONGEST = 130;

/** Every star as a dot. While the camera moves it leaves a tail, which thins out to nothing. */
export function stars(
  points: readonly Star[],
  {
    beat,
    before,
    color,
    light,
    unit,
    view,
  }: { beat: number; before: View; color: string; light: number; unit: number; view: View },
) {
  const dots = SIZES.map(() => LIGHTS.map(() => ""));
  const tails = LIGHTS.map(() => "");
  const edge = 30;

  for (const { hue, rise, size, x, y } of points) {
    const spot = project(view, x, y, rise);

    if (
      spot.away > 0 &&
      spot.x > -edge &&
      spot.x < view.width + edge &&
      spot.y > -edge &&
      spot.y < view.height + edge
    ) {
      const old = project(before, x, y, rise);
      const moved = old.away > 0 ? Math.hypot(old.x - spot.x, old.y - spot.y) : 0;
      const still = clamp(size * spot.scale * unit, 1.1, 7);
      // A fast star's light is spread along its way, so it's smaller and dimmer than a still one.
      const wide = still / (1 + (moved / 90) * (still / 3));

      const place = Math.max(
        0,
        SIZES.findLastIndex((value) => value <= wide),
      );

      const flicker = Math.sin(beat * (0.5 + hue * 1.7) + hue * 60);
      const fast = Number(moved > 25 && still > LARGE);
      const bright = clamp(Math.floor(hue * 3 + flicker * 0.7) - fast, 0, 2);
      const kept = moved > LONGEST ? LONGEST / moved : 1;
      const [endX, endY] = [mix(spot.x, old.x, kept), mix(spot.y, old.y, kept)];
      const head = `M${fix(spot.x)} ${fix(spot.y)}`;
      const row = dots[place];

      if (row && moved > 1.5 && wide > LARGE) {
        const [across, down] = [
          (-(old.y - spot.y) / moved) * wide * 0.5,
          ((old.x - spot.x) / moved) * wide * 0.5,
        ];

        tails[bright] +=
          `M${fix(spot.x + across)} ${fix(spot.y + down)}L${fix(endX)} ${fix(endY)}L${fix(spot.x - across)} ${fix(spot.y - down)}Z`;

        row[bright] += `${head}h0`;
      } else if (row) {
        row[bright] += moved > 0.6 ? `${head}L${fix(endX)} ${fix(endY)}` : `${head}h0`;
      }
    }
  }

  const drawn = dots.flatMap((row, size) =>
    row.map((path, level) => ({
      opacity: (LIGHTS[level] ?? 1) * light,
      path,
      wide: SIZES[size] ?? 1,
    })),
  );

  const lines = (list: typeof drawn, grow: number, dim: number) =>
    list
      .filter(({ path }) => path)
      .map(
        ({ opacity, path, wide }) =>
          `<path d="${path}" stroke-width="${fix(wide * grow)}" opacity="${(opacity * dim).toFixed(3)}"/>`,
      )
      .join("");

  const trails = tails
    .map(
      (path, level) =>
        `<path d="${path}" opacity="${((LIGHTS[level] ?? 1) * light * 0.7).toFixed(3)}"/>`,
    )
    .join("");

  const large = drawn.filter(({ wide }) => wide >= 3);
  return `<g fill="${color}">${trails}</g><g fill="none" stroke="${color}" stroke-linecap="round"><g filter="url(#soft)">${lines(large, 3.2, 0.7)}</g>${lines(drawn, 1, 1)}</g>`;
}

/** Thin rings and rays around a point. Rings double in size, so some are always in the frame. */
export function rings(
  view: View,
  { color, light, x, y }: { color: string; light: number; x: number; y: number },
) {
  const { x: left, y: top } = project(view, x, y);
  const reach = Math.hypot(view.width, view.height) * 1.3;
  const step = Math.log2(view.zoom);
  const drawn = [];

  for (let power = -2; power < 9; power += 0.5) {
    const size = 60 * 2 ** (power + (step - Math.floor(step)));

    if (size < reach) {
      drawn.push(
        `<circle cx="${fix(left)}" cy="${fix(top)}" r="${fix(size)}" opacity="${smooth(clamp((size - 40) / 160)).toFixed(3)}"/>`,
      );
    }
  }

  for (let ray = 0; ray < 24; ray += 1) {
    const angle = (ray / 24) * Math.PI * 2 + 0.06;
    const [across, down] = [Math.cos(angle), Math.sin(angle)];

    drawn.push(
      `<path d="M${fix(left + across * 60)} ${fix(top + down * 60)}L${fix(left + across * 3000)} ${fix(top + down * 3000)}"/>`,
    );
  }

  return `<g fill="none" stroke="${color}" stroke-width="1.2" opacity="${light}">${drawn.join("")}</g>`;
}

/** The night, as a disc of its own that ends far out, with a glow along the star band. */
export function night(view: View, { edge, red }: { edge: number; red: number }) {
  const { x, y } = project(view, 0, 0);
  const size = edge * view.zoom;
  const lit = clamp(size / 1500) * (1 - red);

  const stops = NIGHT.map(
    (color, index) => `<stop offset="${index * 0.5}" stop-color="${color}"/>`,
  ).join("");

  const reach = Math.min(size, Math.max(view.width, view.height) * 0.75);

  const mist = [
    [-0.62, 0.16, 0.5, "#6f7fd0"],
    [-0.16, -0.05, 0.42, "#b98fc4"],
    [0.36, -0.1, 0.55, "#5b83d6"],
    [0.74, -0.42, 0.4, "#c79a86"],
  ]
    .map(
      ([across, down, wide, color], index) =>
        `<radialGradient id="m${index}"><stop offset="0" stop-color="${color}" stop-opacity=".2"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><ellipse cx="${fix(clamp(x, 0, view.width) + Number(across) * reach)}" cy="${fix(clamp(y, 0, view.height) + Number(down) * reach)}" rx="${fix(Number(wide) * reach * 1.3)}" ry="${fix(Number(wide) * reach * 0.62)}" fill="url(#m${index})" opacity="${lit.toFixed(3)}"/>`,
    )
    .join("");

  return `<radialGradient id="night" gradientUnits="userSpaceOnUse" cx="${fix(view.width / 2)}" cy="${fix(view.height / 2)}" r="${fix(Math.max(view.width, view.height) * 0.72)}">${stops}</radialGradient><circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(size)}" fill="url(#night)"/><g style="mix-blend-mode:screen">${mist}</g>${red > 0 ? `<circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(size)}" fill="${RED}" opacity="${red.toFixed(3)}"/>` : ""}`;
}

/** A shooting star: a head that crosses the frame in half a second, and the tail it leaves. */
export function comet(
  beat: number,
  { at, from, to }: { at: number; from: readonly [number, number]; to: readonly [number, number] },
) {
  const part = (beat - at) / 1.1;

  if (part <= 0 || part >= 1.5) {
    return "";
  }

  const spot = (where: number) => {
    const here = clamp(where);
    return `${fix(mix(from[0], to[0], here))} ${fix(mix(from[1], to[1], here))}`;
  };

  const tail = [0.34, 0.22, 0.12, 0.05].map(
    (long, index) =>
      `<path d="M${spot(part - long)}L${spot(part)}" stroke-width="${1.2 + index}" opacity="${0.25 + index * 0.2}"/>`,
  );

  return `<g stroke="${CREAM}" stroke-linecap="round" opacity="${clamp((1.5 - part) * 2).toFixed(2)}">${tail.join("")}</g>`;
}

/** A constellation that draws itself, star by star. */
export function figure(
  view: View,
  {
    drawn,
    light,
    name,
    size,
    tilt = 0,
    x,
    y,
  }: {
    drawn: number;
    light: number;
    name: FigureName;
    size: number;
    tilt?: number;
    x: number;
    y: number;
  },
) {
  const place = ([across, down]: readonly [number, number]) =>
    project(
      view,
      x + size * (across * Math.cos(tilt) - down * Math.sin(tilt)),
      y + size * (across * Math.sin(tilt) + down * Math.cos(tilt)),
    );

  const lines = FIGURES[name].map((line) => line.map((point) => place(point)));
  const total = lines.reduce((sum, line) => sum + line.length - 1, 0);
  let left = drawn * total;
  let path = "";
  const dots = { bright: "", faint: "" };

  for (const line of lines) {
    for (const [index, spot] of line.entries()) {
      const last = line[index - 1];

      if (last && left > 0) {
        const part = Math.min(1, left);
        path += `M${fix(last.x)} ${fix(last.y)}L${fix(mix(last.x, spot.x, part))} ${fix(mix(last.y, spot.y, part))}`;
        left -= 1;
      }

      // Real constellations have a few bright stars and many faint ones.
      const heap = (index * 7 + line.length) % 4 === 0 ? "bright" : "faint";
      dots[heap] += `M${fix(spot.x)} ${fix(spot.y)}h0`;
    }
  }

  return `<g fill="none" stroke="${CREAM}" stroke-linecap="round" opacity="${light.toFixed(3)}"><path d="${path}" stroke-width="1.7" opacity=".5"/><path d="${dots.faint}" stroke-width="4.2"/><path d="${dots.bright}" stroke-width="22" opacity=".8" filter="url(#soft)"/><path d="${dots.bright}" stroke-width="7.5"/></g>`;
}

export function label(
  text: string,
  {
    anchor = "start",
    color,
    light,
    size,
    weight = 600,
    x,
    y,
  }: {
    anchor?: "end" | "middle" | "start";
    color: string;
    light: number;
    size: number;
    weight?: number;
    x: number;
    y: number;
  },
) {
  return light < 0.01
    ? ""
    : `<text x="${fix(x)}" y="${fix(y)}" font-size="${fix(size)}" font-weight="${weight}" letter-spacing="${fix(size * -0.025)}" fill="${color}" ${color === CREAM ? `stroke="${NIGHT[1]}" stroke-width="${fix(size * 0.12)}" stroke-opacity=".4" stroke-linejoin="round" paint-order="stroke"` : ""} text-anchor="${anchor}" opacity="${light.toFixed(3)}">${text}</text>`;
}

/** A black hole with its disc of light, which the hole bends up over its own back. */
export function hole(
  view: View,
  { beat, light, size, x, y }: { beat: number; light: number; size: number; x: number; y: number },
) {
  const { x: left, y: top } = project(view, x, y);
  const wide = size * view.zoom;

  if (light < 0.01 || wide < 0.5) {
    return "";
  }

  const roll = dice(77);
  const back = ["", "", ""];
  const front = ["", "", ""];
  const lean = -0.2;

  /** The hole bends the far side's light up over itself, the more the closer it passes. */
  const at = (away: number, turned: number) => {
    const [across, down] = [Math.cos(turned) * away, Math.sin(turned) * away];

    const bent =
      down < 0 ? smooth(clamp(-Math.sin(turned) / 0.7)) * smooth(clamp((3.3 - away) / 1.5)) : 0;

    const [out, off] = [across * wide, down * mix(0.17, 0.86, bent) * wide];

    return `${fix(left + out * Math.cos(lean) - off * Math.sin(lean))} ${fix(top + out * Math.sin(lean) + off * Math.cos(lean))}`;
  };

  for (let index = 0; index < 5200; index += 1) {
    const away = 1.5 + 2.7 * roll() ** 1.9;
    const angle = roll() * Math.PI * 2 + (beat * 2.4) / away ** 1.5;
    // The side that turns toward us shines brighter.
    const bright = roll() * 1.9 + 0.75 - Math.cos(angle) * 0.75 - (away - 1.5) * 0.35;
    const row = Math.sin(angle) < 0 ? back : front;

    row[Math.round(clamp(bright, 0, 2))] +=
      `M${at(away, angle)}L${at(away, angle + 0.05)}L${at(away, angle + 0.1)}`;
  }

  const thick = clamp(wide * 0.01, 0.6, 2.4);
  const colors = ["#e8874f", "#f9c98f", "#fff4dc"];

  const lit = (rows: string[], grow = 1, dim = 1) =>
    rows
      .map(
        (path, index) =>
          `<path d="${path}" stroke="${colors[index]}" stroke-width="${fix(thick * grow * (0.8 + index * 0.25))}" opacity="${((0.5 + index * 0.22) * dim).toFixed(2)}"/>`,
      )
      .join("");

  const round = `cx="${fix(left)}" cy="${fix(top)}"`;

  return `<g opacity="${light.toFixed(3)}" fill="none" stroke-linecap="round" stroke-linejoin="round"><radialGradient id="halo"><stop offset=".18" stop-color="#ff9d5c" stop-opacity=".34"/><stop offset=".5" stop-color="#e07a4a" stop-opacity=".1"/><stop offset="1" stop-color="#e07a4a" stop-opacity="0"/></radialGradient><circle ${round} r="${fix(wide * 4.6)}" fill="url(#halo)"/><g filter="url(#soft)">${lit(back, 3, 0.7)}</g>${lit(back)}<circle ${round} r="${fix(wide * 1.24)}" stroke="#ffe2b8" stroke-width="${fix(wide * 0.1)}" filter="url(#soft)"/><circle ${round} r="${fix(wide * 1.18)}" fill="#020409" stroke="#fff6e4" stroke-width="${fix(Math.max(1, wide * 0.028))}"/><g filter="url(#soft)">${lit(front, 3, 0.7)}</g>${lit(front)}</g>`;
}
