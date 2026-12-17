import { type ExamEdition } from "./blueprint-contract";
import { mergeSchedule } from "./blueprint-diff";

/**
 * A save merges before it takes the blueprint's lock, so what a lookup wrote meanwhile (the basis,
 * and the exam's days when this reading states none) comes from the locked row: its dates merge
 * again over that row, by the same rule.
 */
export function carryLookups({
  changedFields,
  latest,
  merged,
  read,
  reading,
}: {
  changedFields: ReadonlySet<string>;
  latest: ExamEdition;
  merged: ExamEdition;
  read: ExamEdition;
  /** What this reading states, before the merge. */
  reading: ExamEdition;
}): ExamEdition {
  const lookedUp = (latest.sourceIds ?? []).filter((id) => !(read.sourceIds ?? []).includes(id));

  if (lookedUp.length === 0) {
    return { ...merged, ...mergeSchedule({ changedFields, current: latest, next: reading }) };
  }

  const lookedUpHashes = Object.entries(latest.annexHashes ?? {}).filter(([id]) =>
    lookedUp.includes(id),
  );

  return {
    ...merged,
    ...mergeSchedule({ changedFields, current: latest, next: reading }),
    annexHashes: merged.annexHashes && {
      ...merged.annexHashes,
      ...Object.fromEntries(lookedUpHashes),
    },
    sourceIds: [...new Set([...(merged.sourceIds ?? []), ...lookedUp])],
  };
}
