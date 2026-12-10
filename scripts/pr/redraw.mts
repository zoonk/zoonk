import { type CaptureItem, buildOf } from "./media.mts";
import { sha256Text } from "./provenance.mts";

/** Whether `now` draws a screen from the same code as `earlier`, whatever its pixels show. */
export type SameCode = (earlier: CaptureItem, now: CaptureItem) => boolean;

/**
 * Two builds of one app draw the same code when they're one known commit with the same uncommitted
 * changes. A retake from a later commit is taken to show that commit's change, so it's read.
 */
export function sameBuild(earlier: CaptureItem, now: CaptureItem): boolean {
  const before = buildOf(earlier);
  const after = buildOf(now);

  return (
    before.app === after.app &&
    before.commit !== "unknown" &&
    before.commit === after.commit &&
    before.changes === after.changes
  );
}

/**
 * What a capture did to draw its pictures: its steps (a steps file's text, or the paths it visited)
 * and who it signed in as. A retake keeps a clean read only when this matches, so another learner's
 * screen at the same path is always read.
 */
export function capturedBy({ email, steps }: { email?: string; steps: string }): string {
  return email ? sha256Text(JSON.stringify({ email, steps })) : sha256Text(steps);
}
