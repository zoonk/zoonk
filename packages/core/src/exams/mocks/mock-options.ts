import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getPartQuestions } from "../../library/exams/part-questions";
import { namesMatch } from "../_utils/name-match";
import { type MockOptionView, type MockShape } from "./mock-contract";
import { isWrittenDay, listDayOptions } from "./mock-day-options";
import { estimateMockMinutes } from "./mock-estimate";
import { type MockTypedPart, listMockLeftOut } from "./mock-left-out";
import { type SubjectShare } from "./mock-subject-shares";
import { type UnpickedChoice } from "./mock-unpicked";
import { listObjectiveSubjectQuestions } from "./objective-subject-parts";
import { countSubjectPaperQuestions, isPartOfAnother } from "./subject-paper-size";
import { getSubjectPace } from "./subject-sections";
import { isQuestionSubject, namesObjectiveSitting } from "./written-subject";

export type MockOption = MockOptionView;

type Subject = ExamStructure["subjects"][number];

export function findAreaSubject({
  area,
  structure,
}: {
  area: string;
  structure: ExamStructure | null;
}): Subject | undefined {
  const subjects = structure?.subjects ?? [];
  const index = matchAreasToSubjects({ areas: [area], subjects }).get(area);

  return index === undefined ? undefined : subjects[index];
}

export function isOptionArea({
  area,
  option,
  structure,
}: {
  area: string;
  option: { area?: string | null; areas: readonly string[] };
  structure: ExamStructure | null;
}): boolean {
  const named = [option.area ?? null, ...option.areas].filter((name) => name !== null);
  const subject = findAreaSubject({ area, structure });

  if (subject) {
    return named.includes(subject.name);
  }

  return named.some((name) => namesMatch(area, name));
}

export function getSubjectShares(structure: ExamStructure | null): SubjectShare[] {
  if (!structure) {
    return [];
  }

  const objective = structure.subjects.filter((subject) =>
    isQuestionSubject({ structure, subject }),
  );

  const names = new Set(objective.map((subject) => subject.name));

  const placements = objective.map((subject) => ({
    parts: listObjectiveSubjectQuestions({ structure, subject }),
    subject,
  }));

  const hasSharedPapers = placements.some(({ parts }) => parts.length > 1);

  const shares = placements.flatMap(({ parts, subject }): SubjectShare[] => {
    const partOf = subject.partOf && names.has(subject.partOf) ? subject.partOf : null;

    return parts.map(({ part, questions }) => ({
      group:
        part && (hasSharedPapers || getPartQuestions({ name: part, structure }) !== null)
          ? part
          : null,
      name: subject.name,
      partOf,
      questions: questions || null,
    }));
  });

  const counted = shares.some((share) => share.questions !== null);

  return shares.flatMap((share) => {
    if (share.questions !== null || share.partOf) {
      return [share];
    }

    const named =
      hasSharedPapers && namesObjectiveSitting({ part: share.group ?? null, structure });

    return counted && !named ? [] : [{ ...share, even: true, questions: 1 }];
  });
}

function getObjectiveSubjects({
  goalAreas,
  structure,
}: {
  goalAreas: readonly string[];
  structure: ExamStructure;
}): Subject[] {
  const studied = new Set(goalAreas.map((area) => findAreaSubject({ area, structure })));

  return structure.subjects.filter(
    (subject) => studied.has(subject) && isQuestionSubject({ structure, subject }),
  );
}

function toSubjectOption({
  pace,
  parts,
  subject,
  structure,
  typed,
}: {
  pace: number | null;
  parts: readonly Subject[];
  subject: Subject;
  structure: ExamStructure;
  typed: readonly MockTypedPart[];
}): MockOption {
  const questions = countSubjectPaperQuestions({ parts, structure, subject });

  const minutes = Math.max(1, Math.round(questions * getSubjectPace({ structure, subject })));

  return {
    area: subject.name,
    areas: [subject.name, ...parts.map((part) => part.name)],
    covers: null,
    day: null,
    estimatedMinutes: estimateMockMinutes({
      minutes,
      pace,
      questions,
      sections: [{ questions }],
      written: [],
    }),
    kind: "area",
    leftOut: listMockLeftOut({ asked: [], day: null, kind: "area", structure, typed }),
    minutes,
    objectiveOnly: true,
    questions,
    written: [],
  };
}

export function listMockOptions({
  goalAreas,
  listening = new Set(),
  pace = null,
  speaking = false,
  structure,
  typed = [],
  unpicked = [],
}: {
  goalAreas: readonly string[];
  listening?: ReadonlySet<string>;
  pace?: number | null;
  speaking?: boolean;
  structure: ExamStructure | null;
  typed?: readonly MockTypedPart[];
  unpicked?: readonly UnpickedChoice[];
}): MockOption[] {
  const subjects = structure ? getObjectiveSubjects({ goalAreas, structure }) : [];
  const days = listDayOptions({ listening, pace, speaking, structure, subjects, typed, unpicked });

  const wholes = subjects.filter((subject) => !isPartOfAnother({ subject, subjects }));

  const bySubject =
    structure && wholes.length > 1
      ? wholes
          .map((subject) =>
            toSubjectOption({
              pace,
              parts: subjects.filter((part) => part.partOf === subject.name),
              structure,
              subject,
              typed,
            }),
          )
          .toSorted((first, second) => second.questions - first.questions)
      : [];

  return [...days, ...bySubject].filter(
    (option) => option.questions > 0 || option.written.length > 0,
  );
}

export function nameOptionAreas({
  goalAreas,
  options,
  structure,
}: {
  goalAreas: readonly string[];
  options: readonly MockOption[];
  structure: ExamStructure | null;
}): MockOption[] {
  const planNames = Map.groupBy(goalAreas, (area) => findAreaSubject({ area, structure })?.name);

  const nameOf = (name: string) => {
    const subject = structure?.subjects.find((candidate) => candidate.name === name);
    const matching = planNames.get(name) ?? [];
    return (matching.length === 1 ? matching[0] : undefined) ?? subject?.shortName ?? name;
  };

  return options.map((option) => {
    const areas = option.areas.map((name) => nameOf(name));

    const sharedTitle = option.sections?.some(
      ({ kind, name }) =>
        kind === "objective" &&
        option.written.includes(name) &&
        areas.every((area) => name.includes(area)),
    );

    return { ...option, areas: sharedTitle ? [] : areas };
  });
}

export function findMockOption({
  options,
  shape,
}: {
  options: readonly MockOption[];
  shape: MockShape;
}): MockOption | null {
  return (
    options.find(
      (option) =>
        (option.kind === shape.kind || (shape.kind === "written" && isWrittenDay(option))) &&
        option.day === shape.day &&
        (option.area ?? null) === (shape.area ?? null),
    ) ?? null
  );
}
