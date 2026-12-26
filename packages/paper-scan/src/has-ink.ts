import { type GrayImage } from "./gray-image.ts";

/** Shade changes slowly across a page, so each small square is judged against its own paper. */
const SQUARE = 24;
/** The box's own printed edge, and what a tilted page lets in of it. */
const EDGE_SHARE = 0.08;
/** How much darker than its paper a pixel is before it could be a pencil's. */
const DARKER = 0.14;
/** A single letter covers far more than this. */
const LEAST_SHARE = 0.0004;

/**
 * Whether anyone wrote in a box cut out of a sheet. It says no only to one that's clean: a doubt is
 * somebody's answer until a person looks at it.
 */
export function hasInk({ data, height, width }: GrayImage): boolean {
  const left = Math.ceil(Math.min(width, height) * EDGE_SHARE);
  let dark = 0;
  let seen = 0;

  for (let top = left; top < height - left; top += SQUARE) {
    for (let start = left; start < width - left; start += SQUARE) {
      const pixels: number[] = [];

      for (let y = top; y < Math.min(top + SQUARE, height - left); y++) {
        for (let x = start; x < Math.min(start + SQUARE, width - left); x++) {
          pixels.push(data[y * width + x]!);
        }
      }

      const paper = pixels.toSorted((a, b) => a - b)[Math.floor(pixels.length * 0.75)]!;
      dark += pixels.filter((pixel) => pixel < paper * (1 - DARKER)).length;
      seen += pixels.length;
    }
  }

  return seen > 0 && dark / seen > LEAST_SHARE;
}
