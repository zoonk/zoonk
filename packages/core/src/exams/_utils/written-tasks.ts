import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSectionName, listWrittenTasks } from "../../library/exams/written-tasks";
import { isWrittenSubject } from "../mocks/written-subject";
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

type Subject = ExamStructure["subjects"][number];

/**
 * The subjects an essay or a paper the notice names without listing its questions belongs to. Its name
 * can hold other subjects' words ("Specific Knowledge and Essay"), so a subject that is a written test
 * comes first, and else one named exactly like it.
 */
function listUnlistedTests({
  names,
  structure,
}: {
  names: readonly string[];
  structure: ExamStructure;
}): Subject[] {
  const tests = structure.subjects.filter((subject) => isWrittenSubject({ structure, subject }));

  if (tests.length > 0) {
    return tests;
  }

  const own = new Set(names.map((name) => normalizeString(name)));

  return structure.subjects.filter(
    ({ group, name, questions }) =>
      own.has(normalizeString(name)) ||
      (questions === null && own.has(normalizeString(group ?? ""))),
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
  subject: Subject;
}): string[] {
  const essayPapers = structure.formats.flatMap(({ kind, sections }) =>
    kind === "essay" ? (sections ?? []) : [],
  );

  const tasks = listWrittenTasks({ structure });
  const isOnly = new Set(tasks.map(({ section }) => section)).size === 1;

  const sections = tasks
    .filter(({ paper, provisional, section }) =>
      provisional && isOnly
        ? listUnlistedTests({ names: [paper, section, ...essayPapers], structure }).some(
            ({ name }) => name === subject.name,
          )
        : subjectNamesSection(subject, paper),
    )
    .map(({ section }) => section);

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
