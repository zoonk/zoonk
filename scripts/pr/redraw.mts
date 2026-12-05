import { type CaptureItem, buildOf } from "./media.mts";
import { commitIncludes } from "./provenance.mts";

/** Whether `now` draws a screen from the same code as `earlier`, whatever its pixels show. */
export type SameCode = (earlier: CaptureItem, now: CaptureItem) => Promise<boolean>;

/**
 * Two builds draw the same code when they're one commit with the same uncommitted changes, or when
 * `now` is a committed descendant of a committed `earlier` that no later change to what draws it
 * outdates (`outdatedBy`, the check's own staleness rule, measured to the checkout's head).
 */
export function sameCodeSince({
  outdatedBy,
  repository,
}: {
  outdatedBy: (item: CaptureItem) => Promise<string | undefined>;
  repository: string;
}): SameCode {
  return async (earlier, now) => {
    const before = buildOf(earlier);
    const after = buildOf(now);

    if (before.commit === "unknown" || after.commit === "unknown") {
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
