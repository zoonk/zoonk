import { normalizeString } from "@zoonk/utils/string";
import { namesMatch } from "../../../exams/_utils/name-match";
import { isWrittenOnly } from "../../../exams/mocks/written-subject";
import { type ExamStructure } from "../blueprint-contract";
import { sharesObjectiveClock } from "../written-tasks";
import { type ExamWord } from "./exam-text";

type Section = NonNullable<ExamStructure["mock"]>["sections"][number];

/**
 * The one written test a paper holds beside its questions ("Prova Objetiva e Prova Discursiva"),
 * when the exam lists that test as a subject: the plan already groups it by that name.
 */
function findWrittenTestSubject({
  paper,
  structure,
}: {
  paper: string;
  structure: ExamStructure;
}): ExamStructure["subjects"][number] | null {
  const tasks = (structure.mock?.sections ?? [])
    .filter((section) => section.kind === "written" && section.name === paper)
    .flatMap((section) => section.tasks ?? []);

  const isNamed = (name: string) =>
    namesMatch(paper, name) ||
    (tasks.length > 0 && tasks.every((task) => namesMatch(task.description, name)));

  const [only, ...others] = structure.subjects.filter(
    (subject) =>
      isNamed(subject.name) &&
      normalizeString(paper) !== normalizeString(subject.name) &&
      isWrittenOnly({ structure, subject }),
  );

  return only && others.length === 0 ? only : null;
}

export function listTaskTexts(section: Section): string[] {
  return (section.tasks ?? [])
    .map((task) => task.description)
    .filter((text) => text.trim().length > 0);
}

/**
 * A paper's questions and its written part can share one name in the documents, so the part's own
 * wording is kept under a text of its own. The daily sweep's SQL builds the same text.
 */
export function toWrittenPartText(paper: string): string {
  return `${paper}: written part`;
}

/** The papers whose objective questions and written part the documents give one name. */
export function listSharedPapers(structure: ExamStructure): string[] {
  const sections = structure.mock?.sections ?? [];

  const shared = sections.filter(
    (section) =>
      section.kind === "written" &&
      section.name.trim().length > 0 &&
      sharesObjectiveClock({ section, sections }),
  );

  return [...new Set(shared.map((section) => section.name))];
}

export function toWrittenPartWord({
  section,
  structure,
}: {
  section: Section;
  structure: ExamStructure;
}): ExamWord {
  const subject = findWrittenTestSubject({ paper: section.name, structure });

  const stated = structure.formats
    .filter(
      ({ kind, sections }) =>
        kind === "essay" && (!sections || sections.length === 0 || sections.includes(section.name)),
    )
    .map((format) => format.citation.passage);

  const asks = [...new Set([...stated, ...listTaskTexts(section)])].filter(
    (text) => text.trim().length > 0,
  );

  return {
    kind: "writtenPart",
    text: toWrittenPartText(section.name),
    ...(asks.length > 0 && { asks }),
    ...(subject && { sameAs: subject.name }),
  };
}
