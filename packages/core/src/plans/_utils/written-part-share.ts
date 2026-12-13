import { namesMatch } from "../../exams/_utils/name-match";
import { getWrittenSections } from "../../exams/_utils/written-tasks";
import { listCountedSubjects } from "../../exams/choices/choice-groups";
import { getScoringName } from "../../exams/scoring/written-points";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listTermShares } from "../../library/exams/subject-shares";

/**
 * A written part's share of the final score, when a final-score term names it: what the subjects
 * whose own test it is take of that term, since the part may also hold questions on other subjects
 * (Unesp's essay is 28 of phase 2's 100 points). A choice's options count once, as a candidate sits
 * them. Null when one of those shares is unknown.
 */
export function getWrittenPartShare({
  part,
  structure,
}: {
  part: string;
  structure: ExamStructure;
}): number | null {
  const terms = structure.mock?.scoring.finalShares ?? [];
  const names = terms.flatMap(({ parts }) => parts);
  const scoringName = getScoringName({ names, part, structure });

  const index = terms.findIndex(
    ({ parts }) => parts.length === 1 && parts.some((name) => namesMatch(name, scoringName)),
  );

  const term = terms[index];

  if (!term) {
    return null;
  }

  const owners = listCountedSubjects(structure).filter((subject) =>
    getWrittenSections({ structure, subject }).includes(part),
  );

  if (owners.length === 0) {
    return term.share;
  }

  const split = listTermShares(structure)[index];
  const shares = owners.map((subject) => split?.get(subject) ?? null);

  if (shares.some((share) => share === null)) {
    return null;
  }

  const total = shares.reduce<number>((sum, share) => sum + (share ?? 0), 0);
  return total > 0 ? total : null;
}
