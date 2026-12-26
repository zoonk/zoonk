import { type ItemFormat } from "@zoonk/db";
import { findAreaSubject } from "../_utils/match-areas";
import { getMockFormatMix, getShapeFormatKey } from "../mocks/mock-format-mix";
import { planOptionMock } from "../mocks/mock-option-plan";
import { type MockOption, listMockOptions } from "../mocks/mock-options";
import { type SharedExam } from "./shared-exam";

type Candidate = {
  difficulty: number | null;
  entry?: unknown;
  format: ItemFormat;
  id: string;
  options: number | null;
  skillId: string;
};

/** One subject of an exam as its own paper, sized as a learner's mock of it is. */
export type SubjectPaper = { option: MockOption; skillIds: string[] };

/** Null when the exam doesn't ask it as a part of its own. */
export function findSubjectPaper({
  exam: { skills, structure },
  part,
}: {
  exam: SharedExam;
  /** As its notice names it. */
  part: string;
}): SubjectPaper | null {
  const name = findAreaSubject({ area: part, structure })?.name;

  // Each student picks one of a choice, such as a foreign language, so a class's paper has none of them.
  const goalAreas = structure.subjects.flatMap((subject) =>
    subject.choiceGroup && subject.name !== name ? [] : [subject.name],
  );

  const option = listMockOptions({ goalAreas, structure }).find(
    ({ area, kind }) => kind === "area" && area === name,
  );

  return option
    ? {
        option,
        skillIds: skills
          .filter(({ subject }) => option.areas.includes(subject))
          .map(({ skillId }) => skillId),
      }
    : null;
}

/** Which of these a paper asks, of the exam's own kinds only and in the numbers of its notice. */
export function pickSubjectPaper({
  candidates,
  exam: { skills, structure },
  option,
}: {
  /** The ones to ask first, first. */
  candidates: readonly Candidate[];
  exam: SharedExam;
  option: MockOption;
}): string[] {
  const mix = getMockFormatMix(structure);
  const areas = new Map(skills.map(({ skillId, subject }) => [skillId, subject]));

  const plan = planOptionMock({
    candidates: candidates.flatMap(({ difficulty, id, skillId, ...shape }) => {
      const format = getShapeFormatKey({ mix, shape });

      return format === null
        ? []
        : [
            {
              answered: false,
              area: areas.get(skillId) ?? null,
              difficulty,
              format,
              itemFormat: shape.format,
              itemId: id,
              skillId,
            },
          ];
    }),
    option,
    structure,
  });

  return plan.sections.flatMap(({ itemIds }) => itemIds);
}
