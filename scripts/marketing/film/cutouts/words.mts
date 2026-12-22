/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
import { type Layer, type Moment } from "../stage.mts";
import { COLORS, type Color, pose } from "./paper.mts";

type Words = {
  color?: Color;
  /** The most the words may take across. */
  fit: number;
  /** The beat they're gone. */
  gone?: number;
  id: string;
  /** The beat each word lands on, or the first one's, with the rest a quarter beat apart. */
  on: readonly number[] | number;
  rotate?: number;
  size: number;
  x: number;
  y: number;
};

const PRINT = [1.16, 1.05, 0.98, 1];

/** Words printed straight onto the scene, one at a time. `\n` starts a line. */
export function print(
  { beat }: Moment,
  text: string,
  { color = "black", fit, gone, id, on, rotate = 0, size, x, y }: Words,
): Layer[] {
  if (gone !== undefined && beat >= gone) {
    return [];
  }

  const lines = text.split("\n").map((line) => line.split(" "));
  const count = lines.flat().length;
  const beats = typeof on === "number" ? Array.from({ length: count }, (_, i) => on + i / 4) : on;
  let index = -1;

  const html = lines
    .map((line) => {
      const spans = line.map((word) => {
        index += 1;
        const at = beats[Math.min(index, beats.length - 1)] ?? 0;
        const shown = beat >= at - 1e-6;
        return `<span style="display:inline-block;visibility:${shown ? "visible" : "hidden"};transform-origin:0 100%;transform:scale(${pose(beat, at, PRINT)})">${word}</span>`;
      });

      return `<div>${spans.join(" ")}</div>`;
    })
    .join("");

  return [
    {
      fit,
      html: `<div style="font-weight:800;letter-spacing:-.052em;line-height:.93;white-space:nowrap;display:inline-block;font-size:${size}px;color:${COLORS[color]}">${html}</div>`,
      id,
      origin: "0 50%",
      rotate,
      width: 2400,
      x,
      y,
    },
  ];
}
