import { type ExamEdition } from "./blueprint-contract";
import { mergeBasis, mergeDates } from "./blueprint-diff";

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

  return {
    ...merged,
    dates: mergeDates({ changedFields, current: latest, next: reading }),
    expectedFrom: mergeBasis({ current: latest, next: reading }),
    sourceIds:
      lookedUp.length > 0
        ? [...new Set([...(merged.sourceIds ?? []), ...lookedUp])]
        : merged.sourceIds,
  };
}
