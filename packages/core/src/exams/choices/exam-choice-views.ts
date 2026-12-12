import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSubjectPoints } from "../../library/exams/subject-points";
import { getSubjectQuestions } from "../../library/exams/subject-questions";
import { sumKnown } from "../_utils/sum-known";
import { findExamQuestions } from "../mocks/mock-structure";
import {
  type ChoiceGroup,
  findChosenOptions,
  findFixedPick,
  isRequiredChoice,
  listChoiceGroups,
  listCountedSubjects,
  listFirstPick,
} from "./choice-groups";
import { type ExamChoiceView } from "./exam-choice-contract";
import { type ExamPicks, toChosenStructure } from "./exam-choices";
import { scopeExamStructure } from "./exam-scope";

type Subject = ExamStructure["subjects"][number];

function isTiedTo({ group, subject }: { group: ChoiceGroup<Subject>; subject: Subject }): boolean {
  return group.options.some((option) => subject.onlyFor?.includes(option.name));
}

/** The options' own test, when they make it up and nothing outside it waits for the pick too. */
function findOptionsTest({
  group,
  structure,
}: {
  group: ChoiceGroup<Subject>;
  structure: ExamStructure;
}): string | null {
  const [test, ...others] = new Set(group.options.map((option) => option.group ?? null));

  const isWhole =
    test &&
    others.length === 0 &&
    structure.subjects.every(
      (subject) =>
        (subject.group !== test || subject.choiceGroup === group.name) &&
        !isTiedTo({ group, subject }),
    );

  return isWhole ? test : null;
}

function statesPoints(structure: ExamStructure): boolean {
  const scoring = structure.mock?.scoring;

  return (
    (scoring?.marking?.length ?? 0) > 0 ||
    (scoring?.parts ?? []).some((part) => part.maxPoints !== null) ||
    structure.subjects.some((subject) =>
      subject.partNumbers?.some((part) => part.maxPoints !== null),
    )
  );
}

function sumPoints({
  structure,
  subjects = listCountedSubjects(structure),
}: {
  structure: ExamStructure;
  subjects?: readonly Subject[];
}): number | null {
  const points = sumKnown(
    subjects.map((subject) => getSubjectPoints({ countedOnly: true, structure, subject })),
  );

  return points === null ? null : Math.round(points);
}

function listStatedCounts({
  structure,
  subjects,
}: {
  structure: ExamStructure;
  subjects: readonly Subject[];
}): number[] {
  return subjects.flatMap((subject) => {
    const count = getSubjectQuestions({ structure, subject });
    return count === null ? [] : [count];
  });
}

/**
 * Counted as a learner who picked the first options takes it, with the subjects only those options
 * sit: every option that combines is the same size.
 */
function describeLeftOut({
  examSubjects = [],
  group,
  structure,
}: {
  examSubjects?: readonly string[];
  group: ChoiceGroup<Subject>;
  structure: ExamStructure;
}): ExamChoiceView["leftOut"] {
  const pick = listFirstPick(group);
  const first = pick.map((option) => option.name);
  const isFixed = Boolean(first[0] && findFixedPick({ group, name: first[0] }));

  const taken = toChosenStructure({
    picks: { examChoices: [{ group: group.name, subjects: first }], examSubjects },
    structure,
  });

  const tied = taken.subjects.filter((subject) =>
    subject.onlyFor?.some((name) => first.includes(name)),
  );

  const options = taken.subjects.filter((subject) => first.includes(subject.name));
  const take = options.length > 0 ? pick.length : 0;

  const combined = group.options.filter((option) => !findFixedPick({ group, name: option.name }));
  const stated = listStatedCounts({ structure, subjects: isFixed ? pick : combined });
  const counts = stated.slice(0, take);
  const tiedCounts = listStatedCounts({ structure, subjects: tied });

  const counted = statesPoints(structure);

  return {
    examPoints: counted ? sumPoints({ structure: taken }) : null,
    examQuestions:
      findExamQuestions({ noticeQuestions: null, structure: taken })?.questions ?? null,
    name: findOptionsTest({ group, structure }) ?? group.name,
    points: counted ? sumPoints({ structure: taken, subjects: [...options, ...tied] }) : null,
    questions:
      counts.length === take && tiedCounts.length === tied.length
        ? [...counts, ...tiedCounts].reduce((sum, count) => sum + count, 0)
        : null,
  };
}

export type UnpickedChoices = {
  hasUnpickedChoice: boolean;
  /** A choice that makes up the whole exam is unpicked, so it's asked even after "Decide later". */
  hasUnpickedRequiredChoice: boolean;
};

export function findUnpickedChoices(views: readonly ExamChoiceView[]): UnpickedChoices {
  const unpicked = views.filter((choice) => choice.subjects.length === 0);

  return {
    hasUnpickedChoice: unpicked.length > 0,
    hasUnpickedRequiredChoice: unpicked.some((choice) => choice.required),
  };
}

/** A short name that two options share can't tell them apart, so both show their full names. */
function listOptions(group: ChoiceGroup<Subject>): ExamChoiceView["options"] {
  const shorts = group.options.map((option) => option.shortName);
  const shared = new Set(shorts.filter((short, index) => short && shorts.indexOf(short) !== index));

  return group.options.map((option) => ({
    fixedPick: findFixedPick({ group, name: option.name }),
    name: option.name,
    shortName: option.shortName && !shared.has(option.shortName) ? option.shortName : null,
  }));
}

export function listExamChoiceViews({
  picks,
  structure: whole,
}: {
  picks: ExamPicks;
  structure: ExamStructure;
}): ExamChoiceView[] {
  const structure = scopeExamStructure({ examSubjects: picks.examSubjects, structure: whole });
  const own = listChoiceGroups(structure);

  // A learner who studies only part of the exam still picks a choice that decides which of its subjects they sit.
  const tying = listChoiceGroups(whole).filter(
    (group) =>
      !own.some(({ name }) => name === group.name) &&
      structure.subjects.some((subject) => isTiedTo({ group, subject })),
  );

  const toView = (group: ChoiceGroup<Subject>, isOwn: boolean): ExamChoiceView => {
    const exam = isOwn ? structure : whole;
    const choice = picks.examChoices.find((item) => item.group === group.name);
    const chosen = choice ? findChosenOptions({ choice, structure: exam }) : null;

    return {
      group: group.name,
      leftOut: isOwn
        ? describeLeftOut({ group, structure })
        : describeLeftOut({ examSubjects: picks.examSubjects, group, structure: whole }),
      options: listOptions(group),
      required: isRequiredChoice({ group, structure }),
      subjects: (chosen ?? []).map((option) => option.name),
      take: group.take,
    };
  };

  return [
    ...own.map((group) => toView(group, true)),
    ...tying.map((group) => toView(group, false)),
  ];
}
