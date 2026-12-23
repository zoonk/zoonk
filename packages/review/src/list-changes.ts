import { diffArrays } from "diff";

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
  const parts = diffArrays([...before], [...after]);

  const changesOf = (side: "after" | "before"): EntryChange[] =>
    parts
      .filter((part) => !(side === "before" ? part.added : part.removed))
      .flatMap((part) =>
        part.value.map((key): EntryChange => {
          if (!part.added && !part.removed) {
            return "kept";
          }

          if (inBefore.has(key) && inAfter.has(key)) {
            return "moved";
          }

          return side === "after" ? "added" : "removed";
        }),
      );

  return { after: changesOf("after"), before: changesOf("before") };
}
