/**
 * The ink frames' color. The buddy's face is always light, so worn it stays dark; a pair drawn
 * alone on a dark page sets `--glasses-ink` to a light one.
 */
export const INK = "var(--glasses-ink, #221b52)";

export const HIGHLIGHT = { fill: "none", stroke: "#fff", strokeLinecap: "round" } as const;

export type FrameProps = { outline: boolean; uid: string };

/** A stroke's color, or the text color in outline. */
export function ink(outline: boolean, color: string): string {
  return outline ? "currentColor" : color;
}

/** A lens's tint, or none in outline. */
export function lens(outline: boolean, color: string, opacity: number) {
  return outline ? { fill: "none" } : { fill: color, fillOpacity: opacity };
}
