import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getGroupLabel } from "../../library/exams/group-label";
import {
  type ChoiceGroup,
  findChosenOptions,
  findFixedPick,
  isRequiredChoice,
  listChoiceGroups,
} from "./choice-groups";
import { type ExamChoiceView } from "./exam-choice-contract";
import { type ExamPicks } from "./exam-choices";
import { resolveExamSubjects, scopeExamStructure } from "./exam-scope";

type Subject = ExamStructure["subjects"][number];

function isTiedTo({ group, subject }: { group: ChoiceGroup<Subject>; subject: Subject }): boolean {
  return group.options.some((option) => subject.onlyFor?.includes(option.name));
}

/** The options' own test, when they make it up and nothing outside it waits for the pick too. */
export function findOptionsTest({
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

export function legacyLeftOut(name: string): ExamChoiceView["leftOut"] {
  return { examPoints: null, examQuestions: null, name, points: null, questions: null };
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
function listOptions(
  group: Pick<ChoiceGroup<Subject>, "fixedPicks" | "options">,
): ExamChoiceView["options"] {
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
  const own = listChoiceGroups(structure, structure === whole ? picks.examChoices : []);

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

    const removed = choice?.subjects.filter(
      (name) => !group.options.some((option) => option.name === name),
    );

    const headings = new Set(
      group.options.map((subject) => getGroupLabel({ structure: exam, subject })),
    );

    const [section] = headings;

    return {
      group: group.name,
      ...(section && headings.size === 1 && { section }),
      ...(choice && !chosen && { unavailable: removed?.length ? removed : choice.subjects }),
      leftOut: legacyLeftOut(findOptionsTest({ group, structure: exam }) ?? group.name),
      options: listOptions(group),
      required: isRequiredChoice({ group, structure }),
      subjects: (chosen ?? []).map((option) => option.name),
      take: group.take,
    };
  };

  const { missing, named } = resolveExamSubjects({
    examSubjects: picks.examSubjects,
    structure: whole,
  });

  const options = whole.subjects.filter((subject) => !named.has(subject.name));

  const replacements =
    options.length > 0
      ? missing.map((group) => ({
          group,
          leftOut: legacyLeftOut(group),
          options: listOptions({ fixedPicks: [], options }),
          required: true,
          subjects: [],
          take: 1,
          unavailable: [group],
        }))
      : [];

  return [
    ...replacements,
    ...own.map((group) => toView(group, true)),
    ...tying.map((group) => toView(group, false)),
  ];
}
