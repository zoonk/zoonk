import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { namesMatch } from "./name-match";

function subjectNamesSection(
  { group, name }: { group?: string | null; name: string },
  section: string,
): boolean {
  return namesMatch(section, name) || (typeof group === "string" && namesMatch(section, group));
}

export function getWrittenTaskOptions(structure: ExamStructure) {
  return (structure.mock?.sections ?? [])
    .filter((section) => section.kind === "written")
    .flatMap((section) =>
      (section.tasks ?? []).map((task) => ({
        description: task.description,
        section: section.name,
        subjects:
          task.subjects ??
          structure.subjects
            .filter((subject) => subjectNamesSection(subject, section.name))
            .map((subject) => subject.name),
      })),
    );
}

/**
 * The written sections that are the subject's own test: named by it or by its own part. A task's
 * `subjects` are what it asks about, so they don't make a section theirs.
 */
export function getWrittenSections({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): string[] {
  const sections = (structure.mock?.sections ?? [])
    .filter((section) => section.kind === "written" && (section.tasks ?? []).length > 0)
    .map((section) => section.name)
    .filter((name) => subjectNamesSection(subject, name));

  return [...new Set(sections)];
}

export function getWrittenTasks({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): string[] {
  return getWrittenTaskOptions(structure)
    .filter((task) => task.subjects.includes(subject.name))
    .map((task) => task.description);
}
