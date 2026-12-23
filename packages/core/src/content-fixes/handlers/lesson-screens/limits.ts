/** Several phone screens of text: nobody reads it as one. */
export const MAX_SCREEN_TEXT = 1200;

/** As many screens as a lesson written whole may have. */
export const MAX_WRITTEN_SCREENS = 30;

/** One that's longer already can stay as long, or get shorter. */
export function countAllowedScreens(there: number): number {
  return Math.max(MAX_WRITTEN_SCREENS, there);
}
