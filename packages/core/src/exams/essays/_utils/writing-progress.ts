import { type SavedWritingResult, type WritingResult } from "../writing-contract";
import { findNextStep } from "./writing-next-step";

type Criterion = SavedWritingResult["criteria"][number];

const LEVEL_RANK = { complete: 3, missing: 0, partial: 1, strong: 2 } as const;

function findRow(grade: SavedWritingResult, id: string) {
  return grade.kind === "points" ? grade.rows.find((row) => row.id === id) : undefined;
}

/**
 * What a rewrite changed since the version just before it, only where the two grades show it: a
 * criterion is better when its level rose or its fewest points pass that version's most. The
 * criterion that version's step worked on persists when it isn't better.
 */
export function compareWritingProgress({
  current,
  previous,
}: {
  current: SavedWritingResult;
  previous: SavedWritingResult | null;
}): WritingResult["progress"] {
  if (!previous || current.zeroReason) {
    return null;
  }

  const improved = ({ id, level }: Criterion) => {
    const before = previous.criteria.find((criterion) => criterion.id === id);
    const row = findRow(current, id);
    const rowBefore = findRow(previous, id);

    return (
      before !== undefined &&
      (LEVEL_RANK[level] > LEVEL_RANK[before.level] ||
        (row !== undefined &&
          rowBefore !== undefined &&
          row.earned > (rowBefore.range?.high ?? rowBefore.earned)))
    );
  };

  const fixed = current.criteria.filter((criterion) => improved(criterion)).map(({ id }) => id);
  const worked = findNextStep(previous)?.criterionId;

  const persists = current.criteria
    .filter(({ id }) => id === worked && !fixed.includes(id))
    .map(({ id }) => id);

  return fixed.length > 0 || persists.length > 0 ? { fixed, persists } : null;
}
