/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
import { along, mix, words } from "../../../i-want-to/poster.mts";
import { COLORS } from "../../../i-want-to/type.mts";
import { type Layer } from "../../../stage.mts";

/** A fingertip's width. */
const TIP = 74;

/** Rows of a line of type, one under another. */
export const stack = (
  text: string,
  { by = 0.95, color = "ink", size, x, y }: Parameters<typeof words>[1] & { by?: number },
) =>
  text
    .split("\n")
    .map((row, index) => words(row, { color, size, x, y: y + index * size * by }))
    .join("");

/** A captured piece of the app as a card. */
export function card(
  id: string,
  {
    image,
    over = "",
    radius,
    width,
    ...at
  }: Omit<Layer, "html" | "id"> & { image: string; over?: string; radius: number },
): Layer {
  return {
    ...at,
    html: `<div style="position:relative;border-radius:${radius}px;overflow:hidden;background:#fff;box-shadow:0 30px 80px rgb(11 13 12 / .16)"><img src="${image}">${over}</div>`,
    id,
    width,
  };
}

/**
 * The film's cursor when it leaves the letters: a bar that rounds into the dot of a fingertip, as
 * `press` goes from 0 to 1. `x` and `y` are its middle.
 */
export function pointer({
  height,
  press,
  width,
  x,
  y,
}: Record<"height" | "press" | "width" | "x" | "y", number>): Layer {
  const across = mix(width, TIP, press);
  const down = mix(height, TIP, press);

  return {
    html: `<div style="height:${down}px;border-radius:${(press * TIP) / 2}px;background:${COLORS.cobalt};box-shadow:0 0 0 ${press * 9}px #fff"></div>`,
    id: "cursor",
    width: across,
    x: x - across / 2,
    y: y - down / 2,
  };
}

/** A fingertip's tap: down on the beat, and up again. */
export const tap = (beat: number, at: number) =>
  1 - 0.35 * Math.sin(along(beat, at - 0.15, at + 0.25) * Math.PI);
