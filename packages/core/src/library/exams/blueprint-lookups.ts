import { type ExamEdition } from "./blueprint-contract";

/**
 * A save merges before it takes the blueprint's lock, so what a lookup wrote meanwhile (the basis,
 * and the exam's days when this reading states none) comes from the locked row, not the merge.
 */
export function carryLookups({
  datesChanged,
  latest,
  merged,
  read,
}: {
  datesChanged: boolean;
  latest: ExamEdition;
  merged: ExamEdition;
  read: ExamEdition;
}): ExamEdition {
  const lookedUp = (latest.sourceIds ?? []).filter((id) => !(read.sourceIds ?? []).includes(id));

  return {
    ...merged,
    dates: datesChanged ? merged.dates : latest.dates,
    expectedFrom: latest.expectedFrom ?? merged.expectedFrom,
    sourceIds:
      lookedUp.length > 0
        ? [...new Set([...(merged.sourceIds ?? []), ...lookedUp])]
        : merged.sourceIds,
  };
}
