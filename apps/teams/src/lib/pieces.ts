/**
 * The product screens this site lays on its posters, captured by `marketing:site-stills` from the
 * studio's demo pages (`/demo/<screen>`), whole and at a phone's width. The capture script reads this
 * list too, so it imports nothing.
 *
 * @lintignore Knip's production run doesn't see the capture script that reads this.
 */
export const PIECES = { lesson: "lesson-average" } as const satisfies Record<string, string>;

export type PieceName = keyof typeof PIECES;
