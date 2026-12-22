/* oxlint-disable no-magic-numbers -- Curve steps and type metrics. */
/**
 * Geist's heaviest letters as shapes, so a word can bend, stretch, fly apart or be sampled. A letter's
 * points are in pixels, down from its baseline.
 *
 * `glyphs.py` writes the letters' outlines, widths and kerning to `glyphs.json`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const COLORS = { cobalt: "#1340f1", cream: "#f3f0e7", ink: "#0b0d0c", white: "#ffffff" };
export type Color = keyof typeof COLORS;

export type Point = readonly [number, number];
export type Letter = { char: string; outlines: Point[][]; width: number; x: number };
export type Word = { letters: Letter[]; size: number; width: number };
type Place = (x: number, y: number) => Point;

const glyph = z.object({ outlines: z.array(z.array(z.number())), width: z.number() });

const font = z
  .object({ glyphs: z.record(z.string(), glyph), kern: z.record(z.string(), z.number()) })
  .parse(JSON.parse(readFileSync(join(import.meta.dirname, "glyphs.json"), "utf8")));

const EM = 1000;
const TRACKING = -45;

function shapeOf(char: string) {
  const shape = font.glyphs[char];

  if (!shape) {
    throw new Error(`No shape for “${char}” in glyphs.json: add it with glyphs.py`);
  }

  return shape;
}

/** A letter's sides at a size. The file lists each side as x, y, x, y… */
const sized = (outlines: number[][], scale: number) =>
  outlines.map((outline) =>
    Array.from({ length: outline.length / 2 }, (_, index): Point => [
      (outline[index * 2] ?? 0) * scale,
      (outline[index * 2 + 1] ?? 0) * scale,
    ]),
  );

/** A line of type set at a size, letter by letter. */
export function set(text: string, size: number): Word {
  const scale = size / EM;
  let x = 0;

  const letters = Array.from(text, (char, index) => {
    const next = text[index + 1];
    const { outlines, width } = shapeOf(char);

    const letter = { char, outlines: sized(outlines, scale), width: width * scale, x: x * scale };

    x += width + (next === undefined ? 0 : TRACKING + (font.kern[char + next] ?? 0));
    return letter;
  });

  return { letters, size, width: x * scale };
}

/** The size at which every line fits the width, and no more than the most. */
export function fit(lines: readonly string[], width: number, most = Number.POSITIVE_INFINITY) {
  return Math.min(most, ...lines.map((row) => (width * 100) / set(row, 100).width));
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Cuts a long straight side into short ones, so it can bend. */
function bendable(outline: Point[], longest: number) {
  return outline.flatMap((point, index) => {
    const [x, y] = point;
    const [toX, toY] = outline[(index + 1) % outline.length] ?? point;
    const pieces = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / longest));

    return Array.from({ length: pieces }, (_, piece): Point => [
      x + ((toX - x) * piece) / pieces,
      y + ((toY - y) * piece) / pieces,
    ]);
  });
}

/** A letter's outline with every point put where `place` says. */
export function bend(letter: Letter, place: Place, longest = 14) {
  return letter.outlines
    .map((outline) => {
      const points = bendable(outline, longest).map(([x, y]) => {
        const [toX, toY] = place(x + letter.x, y);
        return `${round(toX)} ${round(toY)}`;
      });

      return `M${points.join("L")}Z`;
    })
    .join("");
}

/** A whole line as one path, from its left end on its baseline. */
export function line(text: string, size: number, x = 0, y = 0) {
  return set(text, size)
    .letters.map((letter) =>
      letter.outlines
        .map(
          (outline) =>
            `M${outline.map(([px, py]) => `${round(px + letter.x + x)} ${round(py + y)}`).join("L")}Z`,
        )
        .join(""),
    )
    .join("");
}

/** Whether a point is inside a set word's ink. */
export function inked(word: Word, x: number, y: number) {
  return word.letters.some((letter) => {
    let inside = false;

    for (const outline of letter.outlines) {
      for (const [index, [ax, ay]] of outline.entries()) {
        const [bx, by] = outline[(index + 1) % outline.length] ?? [ax, ay];
        const crosses = ay > y !== by > y;

        if (crosses && x - letter.x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
          inside = !inside;
        }
      }
    }

    return inside;
  });
}
