import { normalizeString } from "@zoonk/utils/string";
import { listChoiceGroups } from "../../exams/choices/choice-groups";
import { type ExamStructure } from "./blueprint-contract";
import { hasNameWords } from "./exam-job";

/** Between a job and its specialty: "Analista de Gestão – Psicologia". */
const NAME_PART = /\s+[–—-]\s+/u;

/** The name all of them start with, such as a job's when they are its specialties; null when they share none. */
export function findSharedName(names: readonly string[]): string | null {
  const [first = [], ...others] = names.map((name) => name.split(NAME_PART));

  const end = first.findIndex((part, index) =>
    others.some((parts) => normalizeString(parts[index] ?? "") !== normalizeString(part)),
  );

  return (end === -1 ? first : first.slice(0, end)).join(" – ") || null;
}

/**
 * The options that are each a job of its own, when one of the notice's choices is between its jobs:
 * a specialty's name never says its job's, so a choice of specialties isn't one.
 */
export function listJobOptions({
  roles,
  structure,
}: {
  roles: readonly string[];
  structure: ExamStructure;
}): string[] {
  const jobs = roles.map((role) => role.split(NAME_PART)[0] ?? role);

  const isJob = (option: string) =>
    jobs.some(
      (job) =>
        hasNameWords({ name: option, part: job }) || hasNameWords({ name: job, part: option }),
    );

  const choice = listChoiceGroups(structure).find(
    ({ options, take }) => take === 1 && options.every(({ name }) => isJob(name)),
  );

  return choice?.options.map(({ name }) => name) ?? [];
}
