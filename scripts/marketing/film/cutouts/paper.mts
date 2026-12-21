/* oxlint-disable no-magic-numbers -- Poses and edges, set by eye. */
/**
 * The cutouts style's kit: torn paper, photos cut from a magazine, the app's screens cut out the
 * same way, and printed words. Everything moves like paper pushed by hand: it jumps between a few
 * poses, lands past its place and settles, and never quite lies still.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Layer, type Moment } from "../stage.mts";

export const COLORS = {
  black: "#121212",
  blue: "#1440F2",
  orange: "#FF4B1F",
  paper: "#F1ECDF",
  white: "#FFFFFF",
  yellow: "#F7C61A",
} as const;

export type Color = keyof typeof COLORS;

/** Poses per beat: every frame of a 24 fps film at 120 BPM. */
const POSES = 12;

/** The pose reached a number of poses after `at`. The last one stays. */
export function pose(beat: number, at: number, poses: readonly number[]) {
  const index = Math.floor((beat - at) * POSES + 1e-6);
  return poses[Math.max(0, Math.min(index, poses.length - 1))] ?? 0;
}

const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;
  return value - Math.floor(value);
};

const seedOf = (text: string) =>
  Array.from({ length: text.length }, (_, at) => text.codePointAt(at) ?? 0).reduce(
    (sum, code) => (sum * 31 + code) % 9973,
    7,
  );

/** Paper moved by hand never sits exactly where it did: a new resting spot four times a beat. */
function rest(id: string, beat: number, amount = 1) {
  const step = Math.floor(beat * 4 + 1e-6);
  const at = (part: number) => (chance(seedOf(id) + step * 7.3 + part) - 0.5) * 2 * amount;
  return { rotate: at(1) * 0.55, x: at(2) * 2.2, y: at(3) * 2.2 };
}

export const image = (name: string) =>
  pathToFileURL(join(import.meta.dirname, "photos", `${name}.webp`)).href;

type Place = { id?: string; rotate?: number; width: number; x: number; y: number };

export type Move = {
  /** The beat it lands on. Without one it's there from the start. */
  at?: number;
  /** Where it slides in from, in pixels. Without it, it's slapped down from above the table. */
  from?: readonly [number, number];
  /** The beat it's pulled away, and where to. */
  out?: { at: number; to: readonly [number, number] };
  /** How much it moves at rest. */
  loose?: number;
  scale?: readonly [number, number] | number;
};

const SLIDE = [1, 0.46, 0.14, -0.05, 0.018, 0];
const SLAP = [1.7, 1.24, 1, 0.955, 1.012, 1];
const AIR = [64, 40, 12, 7, 10, 12];
const PULL = [0, -0.05, 0.12, 0.5, 1.1, 1.8];

type Going = { shadow: number; size: number; turn: number; x: number; y: number };

const STILL: Going = { shadow: 0, size: 1, turn: 0, x: 0, y: 0 };

/** On its way in: slid across the table, or slapped down from above it. */
function arriving(beat: number, { at = -9, from }: Move): Going {
  if (!from) {
    const size = pose(beat, at, SLAP);
    return { ...STILL, shadow: pose(beat, at, AIR), size, turn: (size - 1) * 12 };
  }

  const away = pose(beat, at, SLIDE);
  const [x, y] = from;
  return { shadow: 12 + Math.abs(away) * 26, size: 1, turn: away * 14, x: x * away, y: y * away };
}

/** On its way out, pulled off the table. */
function leaving(beat: number, { out }: Move): Going {
  if (!out) {
    return STILL;
  }

  const gone = pose(beat, out.at, PULL);
  const [x, y] = out.to;
  return { shadow: Math.abs(gone) * 30, size: 1, turn: gone * -18, x: x * gone, y: y * gone };
}

function onTable(beat: number, { at, out }: Move) {
  const landed = at === undefined || beat >= at - 1e-6;
  return landed && !(out && beat >= out.at + 0.5);
}

/** Places a layer on the table: how it arrives, rests and leaves. */
export function put(
  { beat }: Moment,
  { id, rotate = 0, x, y, ...layer }: Omit<Layer, "scale" | "shadow">,
  move: Move = {},
): Layer[] {
  if (!onTable(beat, move)) {
    return [];
  }

  const { loose = 1, scale = 1 } = move;
  const [across, down] = typeof scale === "object" ? scale : [scale, scale];
  const come = arriving(beat, move);
  const go = leaving(beat, move);
  const still = rest(id, beat, loose);

  return [
    {
      ...layer,
      id,
      rotate: rotate + still.rotate + come.turn + go.turn,
      scale: [across * come.size, down * come.size],
      shadow: come.shadow + go.shadow,
      x: x + still.x + come.x + go.x,
      y: y + still.y + come.y + go.y,
    },
  ];
}

/** A photo from `photos/`. */
export function photo(
  now: Moment,
  name: string,
  { id = name, ...place }: Place & Pick<Layer, "clip" | "origin">,
  move?: Move,
) {
  return put(now, { ...place, html: `<img src="${image(name)}">`, id }, move);
}

/** One of the app's own screens, cut out with scissors: straight, but never quite square. */
export function screen(
  now: Moment,
  name: string,
  {
    crop,
    id = name,
    zoom = 1,
    ...place
  }: Place & {
    /** The share of its width the card is high, when not all of the screen shows. */
    crop?: number;
    /** How much larger than the card the screen is drawn, from its top left corner. */
    zoom?: number;
  },
  move?: Move,
) {
  const off = (part: number) => (1 + chance(seedOf(id) + part) * 8).toFixed(1);
  const cut = `polygon(${off(1)}px ${off(2)}px, calc(100% - ${off(3)}px) ${off(4)}px, calc(100% - ${off(5)}px) calc(100% - ${off(6)}px), ${off(7)}px calc(100% - ${off(8)}px))`;
  const height = crop ? `height:${place.width * crop}px;` : "";

  return put(
    now,
    {
      ...place,
      html: `<div style="${height}overflow:hidden;background:#fff;padding:10px;clip-path:${cut}"><img src="${now.asset(name)}" style="width:${zoom * 100}%"></div>`,
      id,
    },
    move,
  );
}

function edge(length: number, seed: number, depth: number) {
  const count = Math.max(4, Math.round(length / 13));

  return Array.from({ length: count }, (_, index) => {
    const wide = Math.sin(index / 5.1 + seed) * 0.5 + Math.sin(index / 2.3 + seed * 3) * 0.3;
    return [(index / count) * length, (wide + chance(seed * 91 + index) * 0.9) * depth] as const;
  });
}

function outline(width: number, height: number, seed: number, inset: number, depth: number) {
  const across = width - inset * 2;
  const down = height - inset * 2;
  const right = width - inset;
  const bottom = height - inset;

  const points = [
    ...edge(across, seed, depth).map(([along, out]) => [inset + along, inset + out]),
    ...edge(down, seed + 1, depth).map(([along, out]) => [right - out, inset + along]),
    ...edge(across, seed + 2, depth).map(([along, out]) => [right - along, bottom - out]),
    ...edge(down, seed + 3, depth).map(([along, out]) => [inset + out, bottom - along]),
  ];

  return points.map((point) => point.map((value) => value.toFixed(1)).join(",")).join(" ");
}

/** A piece of colored paper torn on all sides, with the white core showing along the tear. */
export function torn(
  now: Moment,
  {
    color,
    height,
    id,
    seed = seedOf(id),
    ...place
  }: Place & { color: Color; height: number; id: string; seed?: number },
  move?: Move,
) {
  const { width } = place;

  const html = `<svg width="${width}" height="${height}" style="display:block;overflow:visible"><polygon points="${outline(width, height, seed, 4, 10)}" fill="#fff"/><polygon points="${outline(width, height, seed + 0.4, 13, 12)}" fill="${COLORS[color]}"/></svg>`;

  return put(now, { ...place, height, html, id }, move);
}

/** The table a scene is laid on. */
export function ground({ height, width }: Moment, color: Color, id = "ground"): Layer[] {
  return [
    {
      height: height * 1.4,
      html: `<div style="height:100%;background:${COLORS[color]}"></div>`,
      id,
      width: width * 1.4,
      x: -width * 0.2,
      y: -height * 0.2,
    },
  ];
}

/** How long a new sheet takes to cover the last scene, in beats. */
const TURN = 5 / POSES;

/** Slides a new sheet over the last scene, or slaps the ground down when there's nothing under it. */
export function turn(
  now: Moment,
  color: Color,
  under: ((now: Moment) => Layer[]) | null,
  from: "bottom" | "left" | "right" | "top" = "right",
): Layer[] {
  if (!under || now.beat >= TURN) {
    return ground(now, color);
  }

  const { height, width } = now;
  const away = pose(now.beat, 0, [0.62, 0.3, 0.1, 0.02, 0]);
  const x = { bottom: 0, left: -1, right: 1, top: 0 }[from] * away * width * 1.25;
  const y = { bottom: 1, left: 0, right: 0, top: -1 }[from] * away * height * 1.25;

  const [sheet] = torn(now, {
    color,
    height: height * 1.3,
    id: "ground",
    rotate: away * 7,
    width: width * 1.3,
    x: x - width * 0.15,
    y: y - height * 0.15,
  });

  const last = under(now).map((layer) => ({ ...layer, id: `last-${layer.id}` }));
  return sheet ? [...last, { ...sheet, shadow: 40 }] : last;
}

/** A knock to the whole table when something heavy lands. */
export function knock(
  beat: number,
  hits: readonly (readonly [at: number, force: number])[],
  /** A slow push into the picture over the shot, and which way it leans, so nothing sits still. */
  push = 0,
) {
  const live = hits.filter(([at]) => beat >= at - 1e-6 && beat < at + 0.6);

  const sum = (poses: readonly number[]) =>
    live.reduce((total, [at, force]) => total + pose(beat, at, poses) * force, 0);

  return {
    rotate: sum([0.35, -0.3, 0.18, -0.08, 0.04, 0]) + push * beat * 0.1,
    scale: 1 + sum([0.022, 0.012, 0.004, 0]) + Math.abs(push) * beat * 0.008,
    x: sum([-7, 6, -4, 2, 0]),
    y: sum([16, -11, 6, -3, 1, 0]),
  };
}
