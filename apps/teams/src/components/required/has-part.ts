import { type PartRow, type Requirement } from "./part-words";

/** Whose certificate waits to be signed on paper. */
export function listWaiting({ missing }: Requirement) {
  return missing.flatMap(({ id, left, name, workId }) =>
    left === "sheet" && workId ? [{ id, name, workId }] : [],
  );
}

/** Whether a training has anything for the company itself to do or to look at again. */
export function hasPart(
  required: Requirement,
  { recordsHere, rows, runs }: { recordsHere: boolean; rows: readonly PartRow[]; runs: boolean },
): boolean {
  const { changesOn, duties, loose, takesClass } = required;
  const forLead = listWaiting(required).length > 0 || (takesClass && recordsHere);
  const forWhoeverRuns = rows.length + duties.length + loose.length > 0 || changesOn !== null;
  return forLead || (runs && forWhoeverRuns);
}
