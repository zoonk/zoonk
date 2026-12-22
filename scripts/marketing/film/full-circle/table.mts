/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
/**
 * The full circle kit: overhead photos and phones on one sunlit table, all built around a circle
 * that keeps its center in every shot, and its size at every cut.
 */
import { type Layer, type Moment } from "../stage.mts";

export const RADIUS = 410;

/** Where the circle sits. The vertical one leaves room for the words above it. */
export const center = ({ pick }: Moment) => pick({ x: 960, y: 540 }, { x: 540, y: 1120 });

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

/** How far a move has gone, from 0 to 1, leaving fast and arriving softly. */
export const ease = (beat: number, from: number, to: number) =>
  1 - (1 - clamp((beat - from) / (to - from))) ** 4;

/** The same, slow at both ends. */
export const glide = (beat: number, from: number, to: number) => {
  const share = clamp((beat - from) / (to - from));
  return share * share * (3 - 2 * share);
};

/** A prepared picture, which has one file per shape of the film. */
const picture = (now: Moment, name: string, type = "webp") =>
  now.asset(`../photos/${name}-${now.pick("wide", "tall")}.${type}`);

const image = (source: string) =>
  `<img src="${source}" style="display:block;width:100%;height:100%">`;

/** A prepared photo, whose circle is already on the film's circle. */
export const photo = (now: Moment, name: string, id = name): Layer => ({
  height: now.height,
  html: image(picture(now, name)),
  id,
  width: now.width,
  x: 0,
  y: 0,
});

/** A square piece of a photo, placed by its distance from the circle's center, in radii. */
export function piece(
  now: Moment,
  name: string,
  { left, top, type, width }: { left: number; top: number; type?: string; width: number },
): Layer {
  const { x, y } = center(now);

  return {
    html: `<img src="${picture(now, name, type)}" style="display:block;width:100%">`,
    id: "piece",
    width: width * RADIUS,
    x: x + left * RADIUS,
    y: y + top * RADIUS,
  };
}

type Disc = {
  /** Keeps two discs of one photo apart. */
  id?: string;
  /** In parts of the circle's radius. */
  reach: number;
  scale?: number;
  /** Where its center goes, away from the film's circle. */
  shift?: { x: number; y: number };
  turn?: number;
};

/** A round part of a photo that moves on its own, such as a record's label. */
export function disc(now: Moment, name: string, { id, reach, scale, shift, turn }: Disc): Layer {
  const { x, y } = center(now);

  return {
    ...photo(now, name, id ?? `disc-${name}`),
    clip: `circle(${RADIUS * reach}px at ${x}px ${y}px)`,
    origin: `${x}px ${y}px`,
    rotate: turn,
    scale,
    x: shift?.x ?? 0,
    y: shift?.y ?? 0,
  };
}

/** The same uneven leaf in every frame. */
const uneven = (index: number) => Math.abs(Math.sin(index * 12.9898) * 43_758.5453) % 1;

/** A palm frond's shadow: long thin leaves off a curved stem, none alike. */
function frond({ size, turn, x, y }: { size: number; turn: number; x: number; y: number }) {
  const leaves = Array.from({ length: 34 }, (_, index) => {
    const along = index / 34;
    const side = index % 2 ? 1 : -1;
    const length = (330 - 190 * along) * (0.8 + 0.4 * uneven(index));
    const angle = side * (66 - 34 * along + 12 * uneven(index + 50));
    const width = 13 + 9 * uneven(index + 90);

    return `<path transform="translate(${along * 900} ${70 * along ** 2}) rotate(${angle})" d="M0 0Q${length * 0.45} ${-width} ${length} ${side * length * 0.16}Q${length * 0.45} ${width} 0 0Z"/>`;
  });

  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><path d="M-40 0Q450 0 920 74" stroke="#1c0f06" stroke-width="10" fill="none"/>${leaves.join("")}</g>`;
}

/**
 * The sun past a palm at the window. It sways across every photo and phone, so they all lie in the
 * same light. `strength` goes down over a photo with a hard sun of its own, and `aside` keeps the
 * shade off the middle, where a screen has to be read.
 */
export function sunlight(
  now: Moment,
  seconds: number,
  { aside = false, strength = 0.5 }: { aside?: boolean; strength?: number } = {},
): Layer[] {
  const sway = Math.sin(seconds * 0.9);

  const fronds = now.pick(
    [
      { size: 1.05, turn: 24, x: -190, y: -120 },
      aside
        ? { size: 0.8, turn: 148, x: 2130, y: -130 }
        : { size: 0.95, turn: 203, x: 2120, y: 1010 },
    ],
    [
      { size: 0.9, turn: 38, x: -200, y: -160 },
      aside
        ? { size: 0.7, turn: 140, x: 1230, y: 330 }
        : { size: 0.95, turn: 214, x: 1290, y: 1990 },
    ],
  );

  return [
    {
      height: now.height,
      html: `<svg width="${now.width}" height="${now.height}" fill="#1c0f06" style="display:block;overflow:visible;filter:blur(13px)">${fronds.map((leaf) => frond(leaf)).join("")}</svg>`,
      id: "sunlight",
      opacity: strength,
      origin: "0 0",
      rotate: sway * 0.7,
      width: now.width,
      x: sway * 16,
      y: sway * 7,
    },
  ];
}
