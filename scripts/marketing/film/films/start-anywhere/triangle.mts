/* oxlint-disable no-magic-numbers -- A path drawn by eye, in the app's own pixels. */
/** How a finger drags the triangle's top corner: the captures and the film follow the same path. */
export const DRAG = { steps: 40 } as const;

/** Where the finger is from where it started, some part of the way: right, back, then past the start. */
export function dragged(part: number) {
  return { x: 128 * Math.sin(part * Math.PI * 1.22), y: 43 * Math.sin(part * Math.PI) };
}
