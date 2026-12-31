import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSectionName, listWrittenTasks } from "../../library/exams/written-tasks";
import { namesMatch } from "./name-match";

function subjectNamesSection(
  {
    group,
    name,
    choiceGroup,
  }: { group?: string | null; name: string; choiceGroup?: string | null },
  section: string,
): boolean {
  return (
    section === choiceGroup ||
    namesMatch(section, name) ||
    (typeof group === "string" && namesMatch(section, group))
  );
}

/** A paper named as a subject is planned under that subject, its written part included. */
function getWrittenArea({
  section,
  structure,
}: {
  section: { name: string; ownName?: string };
  structure: ExamStructure;
}): string {
  return structure.subjects.some(({ name }) => name === section.name)
    ? section.name
    : getSectionName(section);
}

export function getWrittenTaskOptions(structure: ExamStructure) {
  return (structure.mock?.sections ?? [])
    .filter((section) => section.kind === "written")
    .flatMap((section) =>
      (section.tasks ?? []).map((task) => ({
        description: task.description,
        section: getWrittenArea({ section, structure }),
        subjects:
          task.subjects ??
          structure.subjects
            .filter((subject) => subjectNamesSection(subject, section.name))
            .map((subject) => subject.name),
      })),
    );
}

/**
 * The essay a notice describes with no paper of its own, when it names the subject as where it's
 * sat. A paper it shares with other subjects names them all, so there only the subject's own name counts.
 */
function getEssaySections({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: ExamStructure["subjects"][number];
}): string[] {
  const papers = structure.mock?.sections ?? [];

  const isNamed = structure.formats
    .flatMap(({ kind, sections }) => (kind === "essay" ? (sections ?? []) : []))
    .some((section) =>
      papers.some(({ name }) => namesMatch(name, section))
        ? namesMatch(section, subject.name)
        : subjectNamesSection(subject, section),
    );

  return isNamed ? listWrittenTasks({ structure }).map(({ section }) => section) : [];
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
  const written = (structure.mock?.sections ?? []).filter((section) => section.kind === "written");

  const sections =
    written.length === 0
      ? getEssaySections({ structure, subject })
      : written
          .filter((section) => (section.tasks ?? []).length > 0)
          .filter((section) => subjectNamesSection(subject, section.name))
          .map((section) => getSectionName(section));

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
