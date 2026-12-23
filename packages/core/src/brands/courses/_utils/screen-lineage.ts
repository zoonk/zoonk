import "server-only";
import { type StoredChange } from "../../../content-fixes/contract";

type ScreensChange = Extract<StoredChange, { op: "setScreens" }>;

export type AppliedChange = {
  changes: readonly StoredChange[];
  id: string;
  revertsId: string | null;
};

/** Which screen each new one took the place of, as pairs of ids. */
function pairsOf(change: ScreensChange, reverted: ScreensChange | undefined): [string, string][] {
  if (change.proposal) {
    return change.proposal.screens.flatMap((entry, index): [string, string][] => {
      const next = change.after.screens[index];
      return "id" in entry && next ? [[entry.id, next.id]] : [];
    });
  }

  // An undo puts back what a list of screens replaced, so its pairs are that list's, turned round.
  return (reverted?.proposal?.screens ?? []).flatMap((entry, index): [string, string][] => {
    const now = change.before.screens[index];

    const back = reverted?.before.screens.findIndex(
      (screen) => "id" in entry && screen.id === entry.id,
    );

    const next = back === undefined ? undefined : change.after.screens[back];
    return now && next ? [[now.id, next.id]] : [];
  });
}

/**
 * The ids each current screen had before its lesson got new versions, so what someone wrote over an
 * older one still finds it. `changes` are the lesson's applied changes, newest first.
 */
export function readEarlierIds({
  changes,
  ids,
}: {
  changes: readonly AppliedChange[];
  ids: readonly string[];
}): Map<string, string[]> {
  const screensOf = ({ changes: list }: AppliedChange) =>
    list.find((change): change is ScreensChange => change.op === "setScreens");

  const before = new Map(
    changes.flatMap((applied) => {
      const change = screensOf(applied);
      const reverts = changes.find((other) => other.id === applied.revertsId);

      return change
        ? pairsOf(change, reverts && screensOf(reverts)).map(([was, is]) => [is, was] as const)
        : [];
    }),
  );

  const listEarlier = (id: string): string[] => {
    const was = before.get(id);
    return was === undefined ? [] : [was, ...listEarlier(was)];
  };

  return new Map(ids.map((id) => [id, listEarlier(id)]));
}
