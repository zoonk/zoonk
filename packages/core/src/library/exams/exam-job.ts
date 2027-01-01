import { type Goal } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { isJobExam } from "../../view-models/onboarding/onboarding-steps";
import { type LearnerExamBlueprint, readLearnerExamStructure } from "./words/learner-exam";

/** The job a goal's exam is for, in the learner's words; null for other exams and while unsaid. */
export function readExamJob({ details, kind }: Pick<Goal, "details" | "kind">): string | null {
  const said = isJsonObject(details) ? details : {};
  return isJobExam({ details: said, kind }) ? getString(said, "targetPosition") : null;
}

/** Whole or shortened words only: one spelled almost the same, such as Biologia and Geologia, is another job's. */
export function hasNameWords({ name, part }: { name: string; part: string }): boolean {
  const words = toNameWords(name);
  const needed = toNameWords(part);

  return (
    needed.length > 0 && needed.every((word) => words.some((other) => isSameNameWord(word, other)))
  );
}

/** What the notice was read for, alone and with each of its options, by every name each has. */
function listJobNames(reading: LearnerExamBlueprint): string[][] {
  const roles = [reading.role, reading.officialRole].map((role) => (role ? [role] : []));

  const options = (readLearnerExamStructure(reading)?.subjects ?? []).flatMap((subject) =>
    subject.choiceGroup ? [[subject.name, ...(subject.shortName ? [subject.shortName] : [])]] : [],
  );

  return roles.flatMap((role) => [role, ...options.map((option) => [...role, ...option])]);
}

type JobReading = { job: string; reading: LearnerExamBlueprint };

/** Nothing the learner said is another job's: a notice they're on stays theirs. */
export function fitsExamJob({ job, reading }: JobReading): boolean {
  return listJobNames(reading).some((names) => hasNameWords({ name: names.join(" "), part: job }));
}

/** Nothing they said is another job's, and they said all of one of its names: its job, or an option of it. */
export function isReadForJob({ job, reading }: JobReading): boolean {
  return listJobNames(reading).some(
    (names) =>
      hasNameWords({ name: names.join(" "), part: job }) &&
      names.some((name) => hasNameWords({ name: job, part: name })),
  );
}
