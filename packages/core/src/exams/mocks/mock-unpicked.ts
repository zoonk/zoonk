import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listChoiceGroups } from "../choices/choice-groups";
import { findOptionsTest, listExamChoiceViews } from "../choices/exam-choice-views";
import { type ExamPicks } from "../choices/exam-choices";
import { findSubjectSections, getObjectiveSectionNames } from "./exam-parts";
import { isQuestionSubject } from "./written-subject";

type Subject = ExamStructure["subjects"][number];

/** `days` is empty when no section names the choice's subjects (its options and the subjects only they sit): it's then left out of every day. */
export type UnpickedChoice = { days: number[]; name: string };

function findAskedDays({
  options,
  structure,
}: {
  options: readonly Subject[];
  structure: ExamStructure;
}): number[] {
  const sections = getObjectiveSectionNames(structure);

  const asked = new Set(
    options.flatMap((subject) => findSubjectSections({ sections, structure, subject })),
  );

  return [
    ...new Set(
      (structure.mock?.sections ?? []).flatMap((section) =>
        asked.has(section.name) && section.day !== null ? [section.day] : [],
      ),
    ),
  ];
}

export function listUnpickedChoices({
  picks,
  structure,
}: {
  picks: ExamPicks;
  structure: ExamStructure;
}): UnpickedChoice[] {
  const groups = listChoiceGroups(structure);

  return listExamChoiceViews({ picks, structure }).flatMap((view) => {
    if (view.subjects.length > 0) {
      return [];
    }

    const group = groups.find((item) => item.name === view.group);
    const options = group?.options ?? [];
    const names = new Set(options.map((option) => option.name));

    const tied = structure.subjects.filter((subject) =>
      subject.onlyFor?.some((name) => names.has(name)),
    );

    const objective = [...options, ...tied].filter((subject) =>
      isQuestionSubject({ structure, subject }),
    );

    if (
      objective.length === 0 &&
      structure.mock?.sections.some(
        (section) => section.kind === "written" && section.name === view.group,
      )
    ) {
      return [];
    }

    return [
      {
        days: findAskedDays({ options: objective, structure }),
        name: (group && findOptionsTest({ group, structure })) ?? view.group,
      },
    ];
  });
}

export function listLeftOutChoices({
  day,
  kind,
  unpicked,
}: {
  day: number | null;
  kind: "area" | "full" | "half";
  unpicked: readonly UnpickedChoice[];
}): string[] {
  if (kind === "area") {
    return [];
  }

  return unpicked.flatMap((choice) =>
    day === null || choice.days.length === 0 || choice.days.includes(day) ? [choice.name] : [],
  );
}
