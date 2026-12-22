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

/**
 * Late sun through a tall window: a soft slanted band of light over the table, creeping along, with
 * the shade of a glazing bar low on the right of the object. Words go where neither shade reaches.
 * With `open` there's no bar, only the shaded corner: it's for a table with a phone or the name on
 * it, and goes under them, so nothing dark crosses what has to be read.
 */
export function windowLight(
  now: Moment,
  seconds: number,
  { open = false, strength = 1 }: { open?: boolean; strength?: number } = {},
): Layer[] {
  const { height, width } = now;
  const creep = seconds * 5;
  const slant = height * 0.42;

  const pane = (from: number, to: number) => {
    const left = from * width + creep;
    const right = to * width + creep;
    return `M${left + slant} -80L${right + slant} -80L${right - slant * 0.35} ${height + 80}L${left - slant * 0.35} ${height + 80}Z`;
  };

  const panes = open
    ? now.pick(pane(-0.12, 1.4), pane(-0.38, 2.2))
    : now.pick(pane(-0.12, 0.66) + pane(0.69, 1.05), pane(-0.45, 0.52) + pane(0.58, 1.4));

  return [
    {
      height,
      html: `<svg width="${width}" height="${height}" style="display:block"><defs><filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="30"/></filter><mask id="panes"><rect x="-200" y="-200" width="${width + 400}" height="${height + 400}" fill="#fff"/><path d="${panes}" fill="#000" filter="url(#soft)"/></mask></defs><rect width="${width}" height="${height}" fill="#1a1020" opacity="${0.34 * strength}" mask="url(#panes)"/></svg>`,
      id: "window-light",
      width,
      x: 0,
      y: 0,
    },
  ];
}
