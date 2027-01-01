import { isRequiredChoice, listChoiceGroups } from "../../exams/choices/choice-groups";
import { type ExamChoice } from "../../exams/choices/exam-choices";
import { type LearnerExamBlueprint, readLearnerExamStructure } from "./words/learner-exam";

/** What an exam can be prepared for: one of its jobs, phases or papers. */
export type ExamEntry = {
  name: string;
  /** The pick that makes up the entry, in a notice read for everything it holds. */
  pick: ExamChoice | null;
  reading: LearnerExamBlueprint;
};

/** One of these is all a candidate sits, so each is an entry of its own: a court's two jobs in one notice. */
function listWholePicks(reading: LearnerExamBlueprint): ExamChoice[] {
  const structure = readLearnerExamStructure(reading);

  const choice =
    structure &&
    listChoiceGroups(structure).find(
      (group) => group.take === 1 && isRequiredChoice({ group, structure }),
    );

  return choice ? choice.options.map(({ name }) => ({ group: choice.name, subjects: [name] })) : [];
}

/** A choice that leaves subjects everyone sits, such as a job's specialty, stays inside its entry. */
export function listExamEntries({
  name,
  readings,
}: {
  name: string;
  readings: readonly LearnerExamBlueprint[];
}): ExamEntry[] {
  return readings.flatMap((reading): ExamEntry[] => {
    if (reading.role) {
      return [{ name: reading.role, pick: null, reading }];
    }

    const picks = listWholePicks(reading);

    return picks.length > 0
      ? picks.map((pick) => ({ name: pick.subjects[0] ?? name, pick, reading }))
      : [{ name, pick: null, reading }];
  });
}
