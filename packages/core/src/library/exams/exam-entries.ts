import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { isRequiredChoice, listChoiceGroups } from "../../exams/choices/choice-groups";
import { type ExamChoice } from "../../exams/choices/exam-choices";
import { type LearnerExamBlueprint, readLearnerExamContent } from "./words/learner-exam";

/** What an exam can be prepared for: one of its jobs, phases or papers. */
export type ExamEntry = {
  /** The same in every language, unlike its name. */
  id: string;
  name: string;
  /** The pick that makes up the entry, in a notice read for everything it holds. */
  pick: ExamChoice | null;
  reading: LearnerExamBlueprint;
};

/**
 * In a notice read for several jobs, each is an entry of its own, whatever everyone sits beside it.
 * So is each option of a choice that is all a candidate sits.
 */
export function listPickedEntries(reading: LearnerExamBlueprint): ExamEntry[] {
  const { edition, structure } = readLearnerExamContent(reading);
  const jobs = new Set(edition.jobs);

  const choice = listChoiceGroups(structure).find(
    (group) =>
      group.take === 1 &&
      (group.options.every(({ name }) => jobs.has(name)) || isRequiredChoice({ group, structure })),
  );

  const shortNames = new Set(choice?.options.map(({ name, shortName }) => shortName ?? name));
  const areShortNamesTold = shortNames.size === choice?.options.length;

  return choice
    ? choice.options.map(({ name, shortName }, index) => ({
        id: `${reading.id}:${index}`,
        name: (areShortNamesTold && shortName) || name,
        pick: { group: choice.name, subjects: [name] },
        reading,
      }))
    : [];
}

/**
 * Any other choice, such as a job's specialty or the exam's language, stays inside its entry. A job
 * read on its own is the same one a whole notice offers, so it's listed once.
 */
export function listExamEntries({
  name,
  readings,
}: {
  name: string;
  readings: readonly LearnerExamBlueprint[];
}): ExamEntry[] {
  const roles = new Set(readings.map(({ role }) => normalizeIdentityText(role ?? "")));

  const isReadAlone = ({ name: entry, pick }: ExamEntry) =>
    [entry, ...(pick?.subjects ?? [])].some((option) => roles.has(normalizeIdentityText(option)));

  return readings.flatMap((reading): ExamEntry[] => {
    if (reading.role) {
      return [{ id: reading.roleKey, name: reading.role, pick: null, reading }];
    }

    const offered = listPickedEntries(reading);

    return offered.length > 0
      ? offered.filter((entry) => !isReadAlone(entry))
      : [{ id: reading.roleKey, name, pick: null, reading }];
  });
}
