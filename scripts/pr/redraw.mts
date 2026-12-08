import { type CaptureItem, buildOf } from "./media.mts";
import { type PictureChange } from "./picture-diff.mts";
import { commitIncludes, sha256Text } from "./provenance.mts";

/** Whether `now` draws a screen from the same code as `earlier`, whatever its pixels show. */
export type SameCode = (earlier: CaptureItem, now: CaptureItem) => Promise<boolean>;

/**
 * Two builds of one app draw the same code when they're one commit with the same uncommitted changes, or when
 * `now` is a committed descendant of a committed `earlier` that no later change to what draws it
 * outdates (`outdatedBy`, measured against the checkout's head).
 */
export function sameCodeSince({
  outdatedBy,
  repository,
}: {
  outdatedBy: (item: CaptureItem) => Promise<PictureChange | undefined>;
  repository: string;
}): SameCode {
  return async (earlier, now) => {
    const before = buildOf(earlier);
    const after = buildOf(now);

    if (before.app !== after.app || before.commit === "unknown" || after.commit === "unknown") {
      return false;
    }

    if (before.changes || after.changes) {
      return before.commit === after.commit && before.changes === after.changes;
    }

    if (before.commit === after.commit) {
      return true;
    }

    const [descends, outdated] = await Promise.all([
      commitIncludes({ ancestor: before.commit, commit: after.commit, repository }),
      outdatedBy(earlier),
    ]);

    return descends && outdated === undefined;
  };
}

/**
 * What a capture did to draw its pictures: its steps (a steps file's text, or the paths it visited)
 * and who it signed in as. A retake keeps a clean read only when this matches, so another learner's
 * screen at the same path is always read.
 */
export function capturedBy({ email, steps }: { email?: string; steps: string }): string {
  return email ? sha256Text(JSON.stringify({ email, steps })) : sha256Text(steps);
}
