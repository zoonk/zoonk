/**
 * The one dim behind every overlay's backdrop: black at 50%, 70% in dark mode, never blurred. `overlay-dim` lets the
 * page dim the scrollbar's room too (`globals.css`), which no backdrop reaches.
 */
export const OVERLAY_DIM_CLASS = "overlay-dim bg-black/50 dark:bg-black/70";
