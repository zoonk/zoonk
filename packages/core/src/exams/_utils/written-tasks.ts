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
 * The subjects a written test belongs to: the one with its own name, which tells apart two written
 * on one paper, and else those its paper names, by their name or their part's. When questions share
 * the paper (ENEM's first day), or it names none, it's the one that says it's a written test.
 */
function listTestSubjects({
  isOnly,
  paper,
  section,
  structure,
}: {
  isOnly: boolean;
  paper: string;
  section: string;
  structure: ExamStructure;
}): Subject[] {
  const own = structure.subjects.filter(
    ({ name }) => normalizeString(name) === normalizeString(section),
  );

  if (own.length > 0) {
    return own;
  }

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
          : listTestSubjects({ isOnly, paper, section, structure });

      return owners.some(({ name }) => name === subject.name);
    })
    .map(({ section }) => section);

  return [...new Set(sections)];
}

/** What the plan calls a written test: its subject's name, or its paper's when several share it. */
export function getWrittenTestName({
  section,
  structure,
}: {
  section: string;
  structure: ExamStructure;
}): string {
  const [subject, ...others] = structure.subjects.filter((each) =>
    getWrittenSections({ structure, subject: each }).includes(section),
  );

  return subject && others.length === 0 ? (subject.shortName ?? subject.name) : section;
}

/**
 * A plan can name its written test in words its notice doesn't use. When it's the only test without a
 * paper and one paper has no test, that paper is its own.
 */
export function findLastPaper({
  papers,
  taken,
  unpaired,
}: {
  papers: readonly string[];
  taken: readonly string[];
  /** How many tests have no paper. */
  unpaired: number;
}): string | null {
  const left = papers.filter((paper) => !taken.includes(paper));
  return unpaired === 1 && left.length === 1 ? (left[0] ?? null) : null;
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
