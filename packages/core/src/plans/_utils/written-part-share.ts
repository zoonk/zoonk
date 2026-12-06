import { namesMatch } from "../../exams/_utils/name-match";
import { getWrittenSections } from "../../exams/_utils/written-tasks";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listSubjectShares } from "../../library/exams/subject-shares";

/**
 * A written part's share of the final score, when a final-score term names it: the shares of the
 * subjects whose own test it is, since the part may also hold questions on other subjects (Unesp's
 * essay is 28 of phase 2's 100 points). Null when one of those shares is unknown.
 */
export function getWrittenPartShare({
  part,
  structure,
}: {
  part: string;
  structure: ExamStructure;
}): number | null {
  const term = structure.mock?.scoring.finalShares?.find(
    ({ parts }) => parts.length === 1 && parts.some((name) => namesMatch(name, part)),
  );

  if (!term) {
    return null;
  }

  const shares = listSubjectShares(structure);

  const owners = structure.subjects.flatMap((subject, index) =>
    getWrittenSections({ structure, subject }).includes(part) ? [shares[index] ?? null] : [],
  );

  if (owners.length === 0) {
    return term.share;
  }

  if (owners.some((share) => share === null)) {
    return null;
  }

  const total = owners.reduce<number>((sum, share) => sum + (share ?? 0), 0);
  return total > 0 ? total : null;
}
