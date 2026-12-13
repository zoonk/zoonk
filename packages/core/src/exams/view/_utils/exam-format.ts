import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { toWrittenPartWord } from "../../../library/exams/words/written-part-word";
import { getSectionName, sharesObjectiveClock } from "../../../library/exams/written-tasks";
import { type SubjectLabel, subjectLabels } from "../../_utils/subject-labels";
import { findSubjectSections, getObjectiveSectionNames } from "../../mocks/exam-parts";
import { isPartOfAnother } from "../../mocks/subject-paper-size";
import { isObjectiveSection, isQuestionSubject } from "../../mocks/written-subject";
import { type ExamDay, type ExamFormatDay } from "../exam-view-contract";

function paperSubjects(structure: ExamStructure) {
  const sections = getObjectiveSectionNames(structure);

  const subjects = structure.subjects.filter((subject) =>
    isQuestionSubject({ structure, subject }),
  );

  return Map.groupBy(
    subjects
      .filter((subject) => !isPartOfAnother({ subject, subjects }))
      .flatMap((subject) =>
        findSubjectSections({ sections, structure, subject }).map((paper) => ({
          name: subject.name,
          paper,
        })),
      ),
    (entry) => entry.paper,
  );
}

export function getExamFormat({
  days,
  structure,
  nameOf = subjectLabels({ areas: [], subjects: structure?.subjects ?? [] }),
}: {
  days: readonly ExamDay[];
  structure: ExamStructure | null;
  nameOf?: SubjectLabel;
}): ExamFormatDay[] {
  const sections = structure?.mock?.sections ?? [];

  if (!structure || sections.length === 0) {
    return [];
  }

  const subjects = paperSubjects(structure);

  const numbers = [...new Set(sections.map((section) => section.day ?? 1))].toSorted(
    (a, b) => a - b,
  );

  return numbers.map((day) => {
    const daySections = sections.filter((section) => (section.day ?? 1) === day);

    const shared = (section: (typeof sections)[number]) =>
      section.kind === "written" && sharesObjectiveClock({ section, sections });

    const partNames = new Map(
      daySections
        .filter((section) => shared(section))
        .map((section) => [
          section.name,
          section.ownName ?? toWrittenPartWord({ paper: section.name, structure }).sameAs,
        ]),
    );

    const minutes = daySections
      .filter((section) => !shared(section))
      .map((section) => section.minutes);

    return {
      date: days[day - 1]?.date ?? null,
      day,
      minutes: minutes.every((value) => value !== null)
        ? minutes.reduce<number>((sum, value) => sum + (value ?? 0), 0)
        : null,
      parts: daySections
        .filter((section) => !shared(section) || partNames.get(section.name))
        .map((section) => {
          const unnamed = partNames.has(section.name) && !partNames.get(section.name);
          const names = isObjectiveSection(section) && !unnamed ? subjects.get(section.name) : null;

          return {
            name:
              names?.map(({ name }) => nameOf(name)).join(" · ") ??
              (shared(section) ? partNames.get(section.name) : null) ??
              getSectionName(section),
            questions: section.questions,
            written: section.kind === "written",
          };
        }),
    };
  });
}
