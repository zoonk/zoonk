import { compareLists } from "./compare-lists";

export type EntryChange = "added" | "kept" | "moved" | "removed";

/**
 * Which entries each side adds, removes or moves: an entry both sides have that falls outside
 * their longest common order moved.
 */
export function listChanges({
  after,
  before,
}: {
  after: readonly string[];
  before: readonly string[];
}): { after: EntryChange[]; before: EntryChange[] } {
  const [inBefore, inAfter] = [new Set(before), new Set(after)];
  const runs = compareLists({ after, before });

  const changesOf = (side: "after" | "before"): EntryChange[] =>
    runs
      .filter(({ kind }) => kind !== (side === "after" ? "removed" : "added"))
      .flatMap(({ kind, values }) =>
        values.map((key) =>
          kind !== "kept" && inBefore.has(key) && inAfter.has(key) ? "moved" : kind,
        ),
      );

  return { after: changesOf("after"), before: changesOf("before") };
}
