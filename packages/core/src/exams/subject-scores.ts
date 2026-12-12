import { type ExamStructure } from "../library/exams/blueprint-contract";
import { getPartMaxPoints } from "../library/exams/part-points";
import { listQualifyingParts, listSubjectShares } from "../library/exams/subject-shares";
import { type QualifyingPart } from "./subject-score-contract";

export type SubjectScore = { qualifyingParts?: QualifyingPart[]; share: number | null };

export function listSubjectScores(structure: ExamStructure) {
  const weights = listSubjectShares(structure);

  const shares = weights.includes(null)
    ? listSubjectShares(structure, { requireKnownTotal: true })
    : weights;

  const marking = structure.mock?.scoring.marking ?? [];

  return structure.subjects.map((subject, index) => {
    const parts = listQualifyingParts({ structure, subject });

    const qualifyingParts = parts.map((part) => ({
      max: marking.some((row) => row.part === null || row.part === part.name)
        ? getPartMaxPoints({ marking, part })
        : part.maxPoints,
      minimum: part.minimum,
      name: part.name,
    }));

    const score: SubjectScore = {
      ...(qualifyingParts.length > 0 && { qualifyingParts }),
      share: shares[index] ?? null,
    };

    return { score, subject, weight: weights[index] ?? null };
  });
}
