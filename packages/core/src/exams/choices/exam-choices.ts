import { z } from "zod";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSubjectQuestions } from "../../library/exams/subject-questions";
import { keepSectionKeys } from "../../library/exams/written-tasks";
import { sumKnown } from "../_utils/sum-known";
import { getWritingScope } from "../essays/_utils/writing-scope";
import { findChosenOptions, isTakenWith, listChoiceGroups, listFirstPick } from "./choice-groups";
import { examChoicePickSchema } from "./exam-choice-contract";
import { scopeExamStructure, scopeSections } from "./exam-scope";

type Subject = ExamStructure["subjects"][number];

export type ExamChoice = z.infer<typeof examChoicePickSchema>;

/** Which of an exam's subjects the learner takes: the options they picked, within the subjects they prepare. */
export type ExamPicks = { examChoices: readonly ExamChoice[]; examSubjects: readonly string[] };

const storedPicksSchema = z.object({
  examChoices: z.array(examChoicePickSchema).default([]),
  examSubjects: z.array(z.string()).default([]),
});

export const NO_EXAM_PICKS: ExamPicks = { examChoices: [], examSubjects: [] };

export function readExamPicks(settings: unknown): ExamPicks {
  return storedPicksSchema.safeParse(settings).data ?? NO_EXAM_PICKS;
}

export function isSamePick(first: ExamChoice, second: ExamChoice): boolean {
  return (
    first.group === second.group &&
    first.subjects.length === second.subjects.length &&
    first.subjects.every((subject) => second.subjects.includes(subject))
  );
}

/**
 * The options the learner didn't pick, and the subjects only options they didn't pick sit. Who sits
 * a subject is read from the whole exam, so a learner who studies part of it (`structure`) still
 * leaves out another specialty's subjects.
 */
function listUnchosenOptions({
  choices,
  structure,
  whole = structure,
}: {
  choices: readonly ExamChoice[];
  structure: ExamStructure;
  whole?: ExamStructure;
}): Set<string> {
  const picked = (exam: ExamStructure) =>
    choices.flatMap((choice) =>
      (findChosenOptions({ choice, structure: exam }) ?? []).map((option) => option.name),
    );

  const chosen = new Set(picked(structure));

  const unchosen = new Set(
    listChoiceGroups(structure, structure === whole ? choices : []).flatMap((group) =>
      group.options.flatMap((option) => (chosen.has(option.name) ? [] : [option.name])),
    ),
  );

  const names = new Set(whole.subjects.map((subject) => subject.name));

  const options = new Set(
    whole.subjects.flatMap((subject) => (subject.choiceGroup ? [subject.name] : [])),
  );

  const scoped = structure.subjects.filter((subject) => !unchosen.has(subject.name));

  const taken = new Set([
    ...picked(whole),
    ...scoped.flatMap((subject) => (options.has(subject.name) ? [subject.name] : [])),
  ]);

  return new Set([
    ...unchosen,
    ...structure.subjects.flatMap((subject) =>
      isTakenWith({ names, subject, taken }) ? [] : [subject.name],
    ),
  ]);
}

/** With the first pick of each choice the learner hasn't picked: a candidate's whole exam. */
function withFirstOptions({
  picks,
  whole,
}: {
  picks: ExamPicks;
  whole: ExamStructure;
}): ExamChoice[] {
  const waiting = listChoiceGroups(whole, picks.examChoices).flatMap((group) => {
    const pick = picks.examChoices.find((choice) => choice.group === group.name);
    const isPicked = pick && findChosenOptions({ choice: pick, structure: whole });
    const first = listFirstPick(group).map((option) => option.name);
    return isPicked ? [] : [{ group: group.name, subjects: first }];
  });

  return [...picks.examChoices, ...waiting];
}

/** The subjects the learner doesn't take: outside what they prepare, or options they didn't pick. */
export function listUnchosenSubjects({
  picks,
  structure,
}: {
  picks: ExamPicks;
  structure: ExamStructure;
}): Set<string> {
  const scoped = scopeExamStructure({ examSubjects: picks.examSubjects, structure });
  const kept = new Set(scoped.subjects.map((subject) => subject.name));

  const unchosen = listUnchosenOptions({
    choices: picks.examChoices,
    structure: scoped,
    whole: structure,
  });

  return new Set(
    structure.subjects.flatMap((subject) =>
      kept.has(subject.name) && !unchosen.has(subject.name) ? [] : [subject.name],
    ),
  );
}

export function findSubjectAreas({
  areas,
  names,
  structure,
}: {
  areas: readonly string[];
  names: ReadonlySet<string>;
  structure: ExamStructure;
}): Map<string, string> {
  if (names.size === 0) {
    return new Map();
  }

  const matches = matchAreasToSubjects({ areas, subjects: structure.subjects });

  return new Map(
    [...matches].flatMap(([area, index]) => {
      const name = structure.subjects[index]?.name;
      return name && names.has(name) ? [[area, name] as const] : [];
    }),
  );
}

export function findPartAreas({
  areas,
  structure,
}: {
  areas: readonly string[];
  structure: ExamStructure;
}): Map<string, string> {
  const matches = matchAreasToSubjects({ areas, subjects: structure.subjects });
  const subjectOf = (area: string) => structure.subjects[matches.get(area) ?? -1];

  return new Map(
    areas.flatMap((area) => {
      const partOf = subjectOf(area)?.partOf;
      const whole = partOf && areas.find((other) => subjectOf(other)?.name === partOf);
      return whole ? [[area, whole] as const] : [];
    }),
  );
}

function countChosenParts({
  chosen,
  structure,
  subject,
}: {
  chosen: readonly Subject[];
  structure: ExamStructure;
  subject: Subject;
}): number {
  return chosen
    .filter((option) => option.partOf === subject.name)
    .reduce(
      (total, option) => total + (getSubjectQuestions({ structure, subject: option }) ?? 0),
      0,
    );
}

export function toChosenStructure({
  includePendingWriting = false,
  picks,
  structure: whole,
}: {
  includePendingWriting?: boolean;
  picks: ExamPicks;
  structure: ExamStructure;
}): ExamStructure {
  const structure = scopeExamStructure({ examSubjects: picks.examSubjects, structure: whole });

  if (listChoiceGroups(whole, picks.examChoices).length === 0) {
    return structure;
  }

  const unchosen = listUnchosenOptions({ choices: picks.examChoices, structure, whole });
  const kept = structure.subjects.filter((subject) => !unchosen.has(subject.name));
  const chosen = kept.filter((subject) => subject.choiceGroup && subject.partOf);

  const written = structure.mock && {
    ...structure.mock,
    sections: structure.mock.sections.flatMap((section) => {
      if (section.kind !== "written") {
        return [section];
      }

      const options = kept.filter((subject) => subject.choiceGroup === section.name);
      const selected = options.length === 1 ? options[0] : undefined;
      const paper = selected ? { ...keepSectionKeys(section), ownName: selected.name } : section;

      if (!section.tasks?.length) {
        return [paper];
      }

      const tasks = section.tasks.filter(({ description, subjects }) => {
        const scope = getWritingScope({
          picks,
          structure: whole,
          task: { description, paper: section.name, subjects: subjects ?? null },
        });

        return scope.available || (includePendingWriting && scope.missingChoices.length > 0);
      });

      return tasks.length > 0 ? [{ ...paper, tasks }] : [];
    }),
  };

  const mock = toWaitingMock({ kept, picks, structure: { ...structure, mock: written }, whole });

  return {
    ...structure,
    choiceGroups: structure.choiceGroups?.map(({ fewest, ...group }) =>
      picks.examChoices.some((choice) => choice.group === group.name)
        ? group
        : { ...group, ...(fewest !== undefined && { fewest }) },
    ),
    formats:
      structure.mock?.sections.some(({ kind }) => kind === "written") &&
      !mock?.sections.some(({ kind }) => kind === "written")
        ? structure.formats.filter(({ kind }) => kind !== "essay")
        : structure.formats,
    mock,
    subjects: kept.map((subject) => {
      const parts = countChosenParts({ chosen, structure, subject });

      return parts > 0 && subject.questions !== null
        ? { ...subject, questions: Math.max(0, subject.questions - parts) }
        : subject;
    }),
  };
}

/**
 * While a choice waits for its pick, the mock asks only what the learner studies: each section cut
 * to their subjects' share of what a candidate with the first options sits there, the notice's
 * scoring kept.
 */
function toWaitingMock({
  kept,
  picks,
  structure,
  whole,
}: {
  kept: readonly Subject[];
  picks: ExamPicks;
  structure: ExamStructure;
  whole: ExamStructure;
}): ExamStructure["mock"] {
  const { mock } = structure;
  const choices = withFirstOptions({ picks, whole });
  const unchosen = listUnchosenOptions({ choices, structure, whole });
  const full = structure.subjects.filter((subject) => !unchosen.has(subject.name));

  const sections =
    mock && full.length > kept.length
      ? scopeSections({
          kept: new Set(kept.map((subject) => subject.name)),
          structure: { ...structure, subjects: full },
          waiting: true,
          whole,
        })
      : null;

  if (!mock || !sections) {
    return mock;
  }

  return {
    ...mock,
    sections,
    timeLimitMinutes: sumKnown(
      sections.map((section) => section.minutes),
      0,
    ),
    totalQuestions: sumKnown(
      sections.map((section) => section.questions),
      0,
    ),
  };
}
