/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The map this film flies over: what is where, and how each place is drawn. */
import { type Moment } from "../../stage.mts";
import { type View, clamp, mix, project, ramp } from "../../start-anywhere/camera.mts";
import { type FigureName } from "../../start-anywhere/figures.mts";
import { CREAM, INK, IVORY, cloud, dice, figure, fix, label } from "../../start-anywhere/sky.mts";
import { BEATS } from "./beats.mts";
import { AROUND, NEAR, PAGE, SKY, SUBJECTS } from "./words.mts";

export type Place = { x: number; y: number };

const UNIT = 1000;

/** Where the night ends. Beyond it is paper again. */
export const EDGE = 720 * UNIT;
const PAGE_SIZE = 2600;
export const HOLE_SIZE = 11.5 * UNIT;

export const at = (x: number, y: number): Place => ({ x: x * UNIT, y: y * UNIT });

/** The stars that open: the first question, a language and an exam. */
export const STARS = { exam: at(56, 150), first: at(0, 0), talk: at(-66, 58) } as const;

export const FAR = [
  ...cloud(3, 16_500, { far: 660 * UNIT, near: 3.4 * UNIT }),
  ...cloud(5, 2400, { far: 150 * UNIT, near: 3.4 * UNIT, ...STARS.talk }),
  ...cloud(8, 2400, { far: 150 * UNIT, near: 3.4 * UNIT, ...STARS.exam }),
];

type Page = Place & { count: number; seed: number; size: number };
type Dot = Place & { size: number };

/** A page's own dots, and lines between those that are close. */
function web({ count, seed, size }: Page) {
  const roll = dice(seed);

  const dots: Dot[] = Array.from({ length: count }, () => {
    const [away, angle] = [size * 0.93 * mix(0.09, 1, roll() ** 0.72), roll() * Math.PI * 2];
    return { size: mix(2.6, 8, roll() ** 3), x: Math.cos(angle) * away, y: Math.sin(angle) * away };
  });

  const near = (size * 1.55) / Math.sqrt(count);

  const lines = dots.flatMap((from, index) =>
    dots
      .slice(index + 1)
      .filter((to) => Math.hypot(to.x - from.x, to.y - from.y) < near)
      .slice(0, 2)
      .map((to) => [from, to] as const),
  );

  return { dots, lines };
}

const webs = new Map<number, ReturnType<typeof web>>();

function webOf(page: Page) {
  const known = webs.get(page.seed) ?? web(page);
  webs.set(page.seed, known);
  return known;
}

/** Pages smaller than this are stars. */
const STAR = 26;

/** One page of the atlas: an ivory disc with a dial for a rim. From far away it is a star. */
function disc(view: View, { shown = 1, ...place }: Page & { shown?: number }) {
  const { x, y } = project(view, place.x, place.y);
  // Far away it shrinks faster than the map, from a page into a star.
  const near = place.size * view.zoom;
  const size = Math.max(near * clamp(near / 40, 0.45), 3.2);
  const reach = Math.hypot(view.width, view.height);

  if (x + size < 0 || x - size > view.width || y + size < 0 || y - size > view.height) {
    return "";
  }

  const middle = `cx="${fix(x)}" cy="${fix(y)}"`;

  const halo =
    size < STAR
      ? `<circle ${middle} r="${fix(size + 5)}" fill="${CREAM}" opacity=".6" filter="url(#soft)"/>`
      : `<circle ${middle} r="${fix((size + 5) / 0.7)}" fill="url(#shine)"/>`;

  const paper = `${size < 700 ? halo : ""}<circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(Math.min(size, reach * 4))}" fill="${IVORY}"/>`;

  if (size < STAR) {
    return paper;
  }

  const light = clamp((size - STAR) / 60);

  const dial =
    size < reach * 1.2
      ? Array.from({ length: 120 }, (_, index) => {
          const angle = (index / 120) * Math.PI * 2;
          const from = index % 10 === 0 ? 0.94 : 0.965;
          const [across, down] = [Math.cos(angle) * size, Math.sin(angle) * size];
          return `M${fix(x + across * from)} ${fix(y + down * from)}L${fix(x + across * 0.985)} ${fix(y + down * 0.985)}`;
        }).join("")
      : "";

  const { dots, lines } = webOf(place);
  const byLight = new Map<number, string>();
  const spots = new Map<string, string>();

  const lit = (dot: Dot) => {
    const away = Math.hypot(dot.x, dot.y) / PAGE_SIZE;
    return Math.round(clamp(shown * 2.4 - away * 1.4) * 5) / 5;
  };

  const spot = (dot: Dot) => project(view, place.x + dot.x, place.y + dot.y);

  for (const [from, to] of lines) {
    const level = Math.min(lit(from), lit(to));
    const [a, b] = [spot(from), spot(to)];

    byLight.set(
      level,
      `${byLight.get(level) ?? ""}M${fix(a.x)} ${fix(a.y)}L${fix(b.x)} ${fix(b.y)}`,
    );
  }

  for (const dot of dots) {
    const { x: left, y: top } = spot(dot);
    const wide = Math.round(clamp(dot.size * 2 * view.zoom ** 0.45, 1.5, 15) * 2) / 2;
    const key = `${wide}/${lit(dot)}`;
    spots.set(key, `${spots.get(key) ?? ""}M${fix(left)} ${fix(top)}h0`);
  }

  return `${paper}<g fill="none" stroke="${INK}" stroke-linecap="round" opacity="${light.toFixed(3)}"><circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(size * 0.985)}" stroke-width="1.6"/><circle cx="${fix(x)}" cy="${fix(y)}" r="${fix(size * 0.94)}" stroke-width="1" opacity=".6"/><path d="${dial}" stroke-width="1" opacity=".7"/>${[...byLight].map(([level, drawn]) => `<path d="${drawn}" stroke-width="1.3" opacity="${level * 0.34}"/>`).join("")}${[...spots].map(([key, drawn]) => `<path d="${drawn}" stroke-width="${key.split("/")[0]}" opacity="${key.split("/")[1]}"/>`).join("")}</g>`;
}

/** Subjects spiral out from the first page, far enough apart that no two touch. */
const pages: Page[] = Array.from({ length: 12 }, (_, index) => {
  const angle = index * 2.4 + 0.5;
  const away = 7200 + index * 1750;

  return {
    count: 46,
    seed: 20 + index,
    size: 1750 + ((index * 5) % 4) * 260,
    x: Math.cos(angle) * away,
    y: Math.sin(angle) * away,
  };
});

const HOME: Page = { ...STARS.first, count: 300, seed: 2, size: PAGE_SIZE };
const TALK: Page = { ...STARS.talk, count: 130, seed: 51, size: PAGE_SIZE };
const EXAM: Page = { ...STARS.exam, count: 130, seed: 54, size: PAGE_SIZE };

export const discs = (view: View, shown: number) =>
  `<radialGradient id="shine"><stop offset=".68" stop-color="${CREAM}" stop-opacity=".5"/><stop offset=".8" stop-color="${CREAM}" stop-opacity=".14"/><stop offset="1" stop-color="${CREAM}" stop-opacity="0"/></radialGradient>${[
    ...pages,
    TALK,
    EXAM,
  ]
    .map((place) => disc(view, { ...place, shown: place === TALK || place === EXAM ? shown : 1 }))
    .join("")}${disc(view, { ...HOME, shown })}`;

/** Bright between two zooms, fading over half as much again on both sides. */
const within = (zoom: number, low: number, high: number) =>
  clamp(Math.log(zoom / low) / 0.5 + 1) * clamp(Math.log(high / zoom) / 0.35 + 1);

const NEAR_SPOTS = [
  [300, -170],
  [760, -205],
  [1190, -130],
  [1330, 210],
  [110, 610],
  [560, 640],
  [1010, 600],
  [-440, 260],
] as const;

const NEAR_TALL = [
  [90, -330],
  [430, -240],
  [330, -430],
  [560, -120],
  [60, 800],
  [420, 730],
  [230, 930],
  [250, -620],
] as const;

/** Names on the pages, each at the zoom where there's room to read it. */
export function names(now: Moment, view: View, { quiet, shown }: { quiet: number; shown: number }) {
  const { beat, lang, pick } = now;
  const size = pick(32, 38);
  const near = pick<readonly (readonly [number, number])[]>(NEAR_SPOTS, NEAR_TALL);
  const drawn: string[] = [];
  const close = within(view.zoom, 0.62, 3) * quiet;

  const write = (text: string, place: Place, light: number, big = size) => {
    const { x, y } = project(view, place.x, place.y);

    drawn.push(
      `<circle cx="${fix(x)}" cy="${fix(y)}" r="${big * 0.21}" fill="${INK}" opacity="${light.toFixed(3)}"/>`,
      label(text, { color: INK, light, size: big, x: x + big * 0.5, y: y + big * 0.34 }),
    );
  };

  for (const [index, text] of NEAR[lang].entries()) {
    const [x, y] = near[index] ?? [0, 0];
    const here = beat < BEATS.goal ? ramp(beat, 1.1 + index * 0.26, 1.7 + index * 0.26) : 1;
    write(text, { x, y }, close * here);
  }

  const wider = within(view.zoom, 0.24, 0.42) * quiet * shown;

  for (const [index, text] of PAGE[lang].entries()) {
    const angle = index * 2.4 + 1.1;
    const away = 1050 + index * 128;
    write(text, { x: Math.cos(angle) * away - 200, y: Math.sin(angle) * away }, wider);
  }

  for (const [star, texts] of [
    [STARS.talk, AROUND[lang].talk],
    [STARS.exam, AROUND[lang].exam],
  ] as const) {
    for (const [index, text] of texts.entries()) {
      const [x, y] = near[index] ?? [0, 0];
      write(text, { x: star.x + x, y: star.y + y }, close);
    }
  }

  const far = within(view.zoom, 0.034, 0.1);

  for (const [index, text] of SUBJECTS[lang].entries()) {
    const place = pages[index];

    if (place && far > 0) {
      const { x, y } = project(view, place.x, place.y);

      drawn.push(
        label(text, {
          anchor: "middle",
          color: CREAM,
          light: far,
          size: size * 1.1,
          x,
          y: y + place.size * view.zoom + size * 1.5,
        }),
      );
    }
  }

  return drawn.join("");
}

type Drawn = { name: FigureName; size: number; tilt?: number; x: number; y: number };

const FIGURES_AT: Record<"tall" | "wide", readonly Drawn[]> = {
  tall: [
    { name: "note", size: 40, tilt: 0.12, x: -78, y: -112 },
    { name: "atom", size: 34, x: 80, y: -128 },
    { name: "saturn", size: 32, x: 80, y: -34 },
    { name: "helix", size: 32, tilt: 0.45, x: -86, y: -10 },
    { name: "globe", size: 30, x: -80, y: 158 },
    { name: "bubble", size: 26, x: 2, y: 150 },
    { name: "scales", size: 32, x: 82, y: 164 },
    { name: "temple", size: 31, x: -42, y: 236 },
    { name: "flask", size: 29, x: 48, y: 238 },
  ],
  wide: [
    { name: "note", size: 50, tilt: 0.12, x: -148, y: -40 },
    { name: "helix", size: 30, tilt: 0.5, x: -92, y: -74 },
    { name: "saturn", size: 34, x: -38, y: -52 },
    { name: "atom", size: 36, x: 40, y: -64 },
    { name: "flask", size: 25, tilt: 0.15, x: 110, y: -76 },
    { name: "bubble", size: 25, x: 90, y: 14 },
    { name: "globe", size: 27, x: 176, y: -14 },
    { name: "temple", size: 26, x: 122, y: 78 },
    { name: "scales", size: 32, x: 188, y: 62 },
  ],
};

/** The constellations of the whole sky, drawn one after another as it comes into view. */
export function constellations(now: Moment, view: View) {
  const { beat, lang, pick } = now;
  const far = clamp(Math.log(0.014 / view.zoom) / 0.8) * clamp(Math.log(view.zoom / 0.0012) / 0.6);

  if (far <= 0) {
    return "";
  }

  // Behind the path they step back, so the red is what's read.
  const calm =
    1 - 0.7 * ramp(beat, BEATS.goal, BEATS.goal + 1) - 0.3 * ramp(beat, BEATS.path, BEATS.path + 1);

  return pick(FIGURES_AT.wide, FIGURES_AT.tall)
    .map(({ name, size, tilt, x, y }, index) => {
      const from = BEATS.sky - 2.2 + index * 0.42;
      const drawn = beat < BEATS.goal ? ramp(beat, from, from + 1.7) : 1;
      const spot = project(view, x * UNIT, (y + size * 1.02) * UNIT);

      return `${figure(view, { drawn, light: far * calm, name, size: size * UNIT, tilt, x: x * UNIT, y: y * UNIT })}${label(
        SKY[lang][name],
        {
          anchor: "middle",
          color: CREAM,
          light: far * calm * 0.95 * drawn,
          size: pick(30, 37),
          weight: 600,
          x: spot.x,
          y: spot.y + pick(36, 44),
        },
      )}`;
    })
    .join("");
}
