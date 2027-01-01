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
function hasWords({ name, part }: { name: string; part: string }): boolean {
  const words = toNameWords(name);
  const needed = toNameWords(part);

  return (
    needed.length > 0 && needed.every((word) => words.some((other) => isSameNameWord(word, other)))
  );
}

function isSameJob(first: string, second: string): boolean {
  return hasWords({ name: first, part: second }) && hasWords({ name: second, part: first });
}

/** An option of the notice is a job of its own, or a specialty of the one the notice was read for. */
function isJobOption({
  job,
  option,
  role,
}: {
  job: string;
  option: string;
  role: string;
}): boolean {
  return (
    (hasWords({ name: job, part: option }) || hasWords({ name: option, part: job })) &&
    hasWords({ name: `${role} ${option}`, part: job })
  );
}

/** A notice is the learner's when it was read for their job, or has it as an option. */
export function isReadForJob({
  job,
  reading,
}: {
  job: string;
  reading: LearnerExamBlueprint;
}): boolean {
  const roles = [reading.role ?? "", reading.officialRole ?? ""];

  const options = (readLearnerExamStructure(reading)?.subjects ?? []).flatMap((subject) =>
    subject.choiceGroup ? [subject.name] : [],
  );

  return roles.some(
    (role) => isSameJob(job, role) || options.some((option) => isJobOption({ job, option, role })),
  );
}
