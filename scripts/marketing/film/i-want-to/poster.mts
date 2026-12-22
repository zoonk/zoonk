/* oxlint-disable no-magic-numbers -- Easing curves. */
/** The page every goal is printed on: flat color, shapes, and the ways things move. */
import { type Layer, type Moment } from "../stage.mts";
import { COLORS, type Color, line } from "./type.mts";

export const ink = (path: string, color: Color = "ink", more = "") =>
  `<path d="${path}" fill="${COLORS[color]}" ${more}/>`;

export const words = (
  text: string,
  { color = "ink", size, x, y }: { color?: Color; size: number; x: number; y: number },
) => ink(line(text, size, x, y), color);

export const box = (
  {
    height,
    radius = 0,
    width,
    x,
    y,
  }: Record<"height" | "width" | "x" | "y", number> & { radius?: number },
  color: Color,
  more = "",
) =>
  `<rect x="${x}" y="${y}" width="${Math.max(0, width)}" height="${Math.max(0, height)}" rx="${radius}" fill="${COLORS[color]}" ${more}/>`;

export const disc = (x: number, y: number, radius: number, color: Color, more = "") =>
  `<circle cx="${x}" cy="${y}" r="${Math.max(0, radius)}" fill="${COLORS[color]}" ${more}/>`;

/** One full frame of flat color with shapes on it. */
export const page = (
  { height, width }: Pick<Moment, "height" | "width">,
  ground: Color,
  shapes: string,
  id = "page",
): Layer => ({
  html: `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;background:${COLORS[ground]}">${shapes}</svg>`,
  id,
  width,
  x: 0,
  y: 0,
});

export const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How far along a move is, from 0 to 1, between two beats. */
export const along = (beat: number, from: number, to: number) => clamp((beat - from) / (to - from));

export const mix = (from: number, to: number, part: number) => from + (to - from) * part;

export const out = (part: number) => 1 - (1 - part) ** 4;
export const into = (part: number) => part ** 3;
export const both = (part: number) => (part < 0.5 ? 8 * part ** 4 : 1 - (-2 * part + 2) ** 4 / 2);

/** Arrives fast, goes a little past and settles. */
export const spring = (beats: number, bounce = 9) =>
  beats <= 0 ? 0 : 1 - Math.exp(-6.5 * beats) * Math.cos(bounce * beats);
