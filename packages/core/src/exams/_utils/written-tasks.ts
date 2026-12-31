import { normalizeString } from "@zoonk/utils/string";
import { isWrittenTestName } from "@zoonk/utils/written-test-name";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSectionName, listWrittenTasks } from "../../library/exams/written-tasks";
import { isWrittenSubject, namesObjectiveSitting } from "../mocks/written-subject";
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
 * The subjects a written paper belongs to: those it names, by their own name or their part's. When
 * questions share the paper (ENEM's first day), or it names none, it's the one that says it's a
 * written test.
 */
function listPaperSubjects({
  isOnly,
  paper,
  structure,
}: {
  isOnly: boolean;
  paper: string;
  structure: ExamStructure;
}): Subject[] {
  const named = structure.subjects.filter((subject) => subjectNamesSection(subject, paper));

  if (named.length > 0 && !namesObjectiveSitting({ part: paper, structure })) {
    return named;
  }

  const tests = (named.length === 0 && isOnly ? structure.subjects : named).filter(
    ({ name }) => namesMatch(name, paper) || isWrittenTestName(name),
  );

  return tests.length > 0 ? tests : named;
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
    .filter(({ paper, provisional, section }) => {
      const owners =
        provisional && isOnly
          ? listUnlistedTests({ names: [paper, section, ...essayPapers], structure })
          : listPaperSubjects({ isOnly, paper, structure });

      return owners.some(({ name }) => name === subject.name);
    })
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
