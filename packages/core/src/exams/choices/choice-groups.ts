import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { type ExamChoice } from "./exam-choices";

type Subject = ExamStructure["subjects"][number];

export type ChoiceGroup<T extends Pick<Subject, "choiceGroup" | "name">> = {
  /** The least a candidate takes: `take` unless candidates choose how many. */
  fewest: number;
  /** Options taken only as a whole pick, each in the notice's order: no option is in two. */
  fixedPicks: string[][];
  name: string;
  options: T[];
  take: number;
};

type ChoiceSubjects<T> = Pick<ExamStructure, "choiceGroups"> & { subjects: readonly T[] };

/** The stated fixed picks that name only the choice's options, fit its places and share none. */
function listFixedPicks({
  fixedPicks = [],
  options,
  take,
}: {
  fixedPicks?: readonly (readonly string[])[];
  options: readonly string[];
  take: number;
}): string[][] {
  const fixed = new Set<string>();

  return fixedPicks.flatMap((stated) => {
    const pick = options.filter((option) => stated.includes(option));

    const fits =
      pick.length > 0 &&
      pick.length === new Set(stated).size &&
      pick.length <= take &&
      pick.every((option) => !fixed.has(option));

    if (!fits) {
      return [];
    }

    for (const option of pick) {
      fixed.add(option);
    }

    return [pick];
  });
}

/** The choices a candidate still makes: one stays a choice while they may take fewer than all its options. */
export function listChoiceGroups<T extends Pick<Subject, "choiceGroup" | "name">>(
  { choiceGroups, subjects }: ChoiceSubjects<T>,
  answered: readonly ExamChoice[] = [],
): ChoiceGroup<T>[] {
  const names = [
    ...new Set(subjects.flatMap((item) => (item.choiceGroup ? [item.choiceGroup] : []))),
  ];

  return names
    .map((name) => {
      const stated = choiceGroups?.find((group) => group.name === name);
      const options = subjects.filter((item) => item.choiceGroup === name);
      const take = stated?.take ?? 1;

      return {
        fewest: Math.min(stated?.fewest ?? take, take),
        fixedPicks: listFixedPicks({
          fixedPicks: stated?.fixedPicks,
          options: options.map((option) => option.name),
          take,
        }),
        name,
        options,
        take,
      };
    })
    .filter(
      (group) =>
        answered.some((choice) => choice.group === group.name) ||
        group.fewest < Math.min(group.take, group.options.length) ||
        !isPossiblePick({ group, names: new Set(group.options.map((option) => option.name)) }),
    );
}

/** The whole pick an option is taken in, itself included; null when it combines with any other. */
export function findFixedPick({
  group,
  name,
}: {
  group: Pick<ChoiceGroup<Subject>, "fixedPicks">;
  name: string;
}): string[] | null {
  return group.fixedPicks.find((pick) => pick.includes(name)) ?? null;
}

/**
 * The options a candidate who takes the choice's first option sits: its fixed pick, or the first
 * `fewest` options that combine.
 */
export function listFirstPick<T extends Pick<Subject, "choiceGroup" | "name">>(
  group: ChoiceGroup<T>,
): T[] {
  const [first] = group.options;
  const fixed = first && findFixedPick({ group, name: first.name });

  return fixed
    ? group.options.filter((option) => fixed.includes(option.name))
    : group.options
        .filter((option) => !findFixedPick({ group, name: option.name }))
        .slice(0, group.fewest);
}

/**
 * A pick candidates can make, `whole` when it fills every place: one fixed pick, or options that
 * combine, up to `take` of them (at least `fewest` when whole).
 */
export function isPossiblePick({
  group,
  names,
  whole = false,
}: {
  group: Pick<ChoiceGroup<Subject>, "fewest" | "fixedPicks" | "take">;
  names: ReadonlySet<string>;
  whole?: boolean;
}): boolean {
  const fixed = group.fixedPicks.find((pick) => pick.some((name) => names.has(name)));

  if (fixed) {
    return fixed.length === names.size && fixed.every((name) => names.has(name));
  }

  return names.size >= (whole ? group.fewest : 1) && names.size <= group.take;
}

/**
 * Every subject of the exam is one of the choice's options, part of one or sat only by some of
 * them, so nothing is left to study without a pick.
 */
export function isRequiredChoice({
  group,
  structure,
}: {
  group: ChoiceGroup<Subject>;
  structure: ExamStructure;
}): boolean {
  const options = new Set(group.options.map((option) => option.name));

  return structure.subjects.every(
    (subject) =>
      options.has(subject.name) ||
      options.has(subject.partOf ?? "") ||
      Boolean(subject.onlyFor?.some((name) => options.has(name))),
  );
}

/**
 * A subject only some options' candidates sit (`onlyFor`) goes with those options: taken when one of
 * them is, and by everyone when none of them is in the exam, such as a learner's own part of it.
 */
export function isTakenWith({
  names,
  subject,
  taken,
}: {
  names: ReadonlySet<string>;
  subject: Pick<Subject, "onlyFor">;
  taken: ReadonlySet<string>;
}): boolean {
  const options = (subject.onlyFor ?? []).filter((name) => names.has(name));
  return options.length === 0 || options.some((name) => taken.has(name));
}

/**
 * One place per subject of the exam, a choice's taking its first `take` options and the subjects
 * only those sit: what a candidate sits. `all` is the whole exam's subjects when `subjects` is part
 * of it, so a subject's options are found outside that part.
 */
export function listCountedSubjects<
  T extends Pick<Subject, "choiceGroup" | "name" | "onlyFor" | "partOf">,
>({ all, choiceGroups, subjects }: ChoiceSubjects<T> & { all?: readonly T[] }): T[] {
  const whole = all ?? subjects;
  const names = new Set(whole.map((item) => item.name));
  const own = new Set(subjects.map((item) => item.name));

  const taken = new Set(
    listCountedOptions({ choiceGroups, subjects: whole }).map(({ name }) => name),
  );

  return listCountedOptions({ choiceGroups, subjects }).filter(
    (item) =>
      !(item.partOf && own.has(item.partOf)) && isTakenWith({ names, subject: item, taken }),
  );
}

function listCountedOptions<T extends Pick<Subject, "choiceGroup" | "name">>({
  choiceGroups,
  subjects,
}: ChoiceSubjects<T>): T[] {
  const choices = listChoiceGroups({ choiceGroups, subjects });

  return subjects.filter((item) => {
    const group = choices.find((choice) => choice.name === item.choiceGroup);
    return !group || listFirstPick(group).includes(item);
  });
}

/** The options a pick names, in the notice's order; null unless they're options of its choice that candidates can take together. */
export function findChosenOptions({
  choice,
  structure,
}: {
  choice: ExamChoice;
  structure: ExamStructure;
}): Subject[] | null {
  const group = listChoiceGroups(structure, [choice]).find((item) => item.name === choice.group);
  const names = new Set(choice.subjects);
  const options = group?.options.filter((option) => names.has(option.name)) ?? [];

  return group && options.length === names.size && isPossiblePick({ group, names })
    ? options
    : null;
}
