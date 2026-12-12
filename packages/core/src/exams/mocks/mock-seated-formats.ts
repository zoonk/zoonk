import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type MockFormat } from "./mock-format-mix";
import { toSubjectCandidates } from "./mock-option-plan";
import { getSubjectShares } from "./mock-options";
import {
  type MockCandidate,
  type MockPlan,
  getMockDays,
  getPlannedItemIds,
  planMock,
} from "./mock-plan";

export type SubjectSkills = { name: string; skillIds: readonly string[] };

/**
 * What the paper seats of each format from each subject when every subject has more questions of
 * every format it asks than the paper needs, both routes of an adaptive module included.
 */
export function seatEveryFormat({
  canSeat,
  mix,
  plan,
  size,
  structure,
  subjects,
}: {
  canSeat: (subject: string, format: MockFormat) => boolean;
  mix: readonly MockFormat[];
  plan: MockPlan;
  size: number;
  structure: ExamStructure | null;
  subjects: readonly SubjectSkills[];
}): Map<string, Map<string, number>> {
  // Interleaved, so subjects the notice doesn't count share what's left, as a real bank would.
  const bank = Array.from({ length: size }, (_, index) =>
    subjects.flatMap(({ name, skillIds }) =>
      mix.flatMap((format): MockCandidate[] =>
        canSeat(name, format)
          ? [
              {
                answered: false,
                area: name,
                difficulty: null,
                format: format.key,
                itemFormat: isNumeric(format) ? "numeric" : "multipleChoice",
                itemId: `${name}#${format.key}#${index}`,
                skillId: skillIds[index % skillIds.length] ?? name,
              },
            ]
          : [],
      ),
    ),
  ).flat();

  const seated = planMock({
    adaptive: structure?.mock?.adaptive ?? false,
    candidates: toSubjectCandidates({ candidates: bank, structure }),
    fullLength: plan.fullLength,
    mockNumber: Math.max(0, getMockDays(structure).indexOf(plan.day)),
    structure,
    subjectShares: getSubjectShares(structure),
  });

  const byId = new Map(bank.map((candidate) => [candidate.itemId, candidate]));
  const counts = new Map<string, Map<string, number>>();

  for (const itemId of getPlannedItemIds(seated)) {
    const candidate = byId.get(itemId);

    if (candidate?.area && candidate.format) {
      const bySubject = counts.get(candidate.format) ?? new Map<string, number>();
      bySubject.set(candidate.area, (bySubject.get(candidate.area) ?? 0) + 1);
      counts.set(candidate.format, bySubject);
    }
  }

  return counts;
}

function isNumeric(format: MockFormat): boolean {
  return format.writer.kind === "item" && format.writer.answerFormat.format === "numeric";
}
