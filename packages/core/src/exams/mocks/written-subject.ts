import { isInPart } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listOrderedSubjectGroups } from "../../library/exams/group-label";
import { getPartQuestions } from "../../library/exams/part-questions";
import { findSubjectPartNumbers, listSubjectParts } from "../../library/exams/subject-membership";
import { getSectionName } from "../../library/exams/written-tasks";
import { namesMatch } from "../_utils/name-match";

type StructureSection = NonNullable<ExamStructure["mock"]>["sections"][number];

export function isObjectiveSection(section: StructureSection): boolean {
  return section.kind === undefined || section.kind === "objective";
}

const WRITTEN_TEST = String.raw`(?:prova\s+)?(?:discursiva|reda[cç][aã]o|essay|pe[cç]a t[eé]cnica)`;

const WRITTEN_SUBJECT_NAME = new RegExp(`^${WRITTEN_TEST}(?:\\s*\\(${WRITTEN_TEST}\\))?$`, "iu");

function namesWrittenTest({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Pick<ExamStructure["subjects"][number], "choiceGroup" | "group" | "name" | "questions">;
}): boolean {
  const choice = subject.questions === null ? (subject.choiceGroup ?? "") : "";

  const names = new Set(
    [subject.name, subject.group ?? "", choice].map((name) => normalizeString(name)),
  );

  const isWrittenSectionName = (structure.mock?.sections ?? []).some(
    (section) =>
      section.kind === "written" &&
      [section.name, getSectionName(section)].some((name) => names.has(normalizeString(name))),
  );

  return (
    isWrittenSectionName ||
    (subject.questions === null && WRITTEN_SUBJECT_NAME.test(subject.name.trim()))
  );
}

const PAPER_KINDS = ["listening", "practical", "speaking"] as const;

type PaperKind = (typeof PAPER_KINDS)[number];

type NamedSubject = Pick<
  ExamStructure["subjects"][number],
  "choiceGroup" | "group" | "name" | "otherGroups" | "partNumbers" | "questions"
>;

/** The kind of paper a subject is sat as when it isn't questions on a page; null for those. */
export function getPaperKind({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: NamedSubject;
}): PaperKind | null {
  const names = new Set([subject.name, subject.group ?? ""].map((name) => normalizeString(name)));

  const paper = (structure.mock?.sections ?? []).find(
    (section) =>
      PAPER_KINDS.some((kind) => kind === section.kind) && names.has(normalizeString(section.name)),
  );

  return PAPER_KINDS.find((kind) => kind === paper?.kind) ?? null;
}

export function isQuestionSubject({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: NamedSubject;
}): boolean {
  return getPaperKind({ structure, subject }) === null && !isWrittenOnly({ structure, subject });
}

type SubjectPart = { part: string | null; structure: ExamStructure; subject: NamedSubject };

export function namesObjectiveSitting({
  part,
  structure,
}: Pick<SubjectPart, "part" | "structure">) {
  return (
    part !== null &&
    (structure.mock?.sections ?? []).some(
      (section) => isObjectiveSection(section) && namesMatch(part, section.name),
    )
  );
}

export function isWrittenTestInPart({ part, structure, subject }: SubjectPart): boolean {
  if (!namesWrittenTest({ structure, subject: { ...subject, group: part } })) {
    return false;
  }

  const ownTest = namesWrittenTest({ structure, subject: { ...subject, group: null } });
  const parts = listSubjectParts(subject);
  const questions = part === null ? null : getPartQuestions({ name: part, structure });

  if (parts.length === 1) {
    const section = structure.mock?.sections.find(
      (entry) => entry.kind === "written" && entry.name === part,
    );

    if (
      subject.questions !== null &&
      !WRITTEN_SUBJECT_NAME.test(subject.name.trim()) &&
      (namesObjectiveSitting({ part, structure }) || (questions !== null && !section))
    ) {
      return false;
    }

    return (
      ownTest || (subject.questions === null && (questions === null || section?.questions === null))
    );
  }

  if (namesObjectiveSitting({ part, structure })) {
    return false;
  }

  if (ownTest && parts.some((other) => namesObjectiveSitting({ part: other, structure }))) {
    return true;
  }

  return (
    questions === null && typeof findSubjectPartNumbers({ part, subject })?.questions !== "number"
  );
}

export function findSubjectNamedPlace({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: NamedSubject;
}): string | null {
  const parts = listSubjectParts(subject);
  const written = parts.filter((part) => isWrittenTestInPart({ part, structure, subject }));

  return (written.length === 1 ? written[0] : parts[0]) ?? null;
}

export function isWrittenSubject(input: { structure: ExamStructure; subject: NamedSubject }) {
  return listSubjectParts(input.subject).some((part) => isWrittenTestInPart({ ...input, part }));
}

export function isWrittenPart({ name, structure }: { name: string; structure: ExamStructure }) {
  const written = (structure.mock?.sections ?? []).filter((entry) => entry.kind === "written");

  if (written.some((entry) => entry.ownName === name)) {
    return true;
  }

  if (
    written.some((entry) => entry.name === name) &&
    !namesObjectiveSitting({ part: name, structure })
  ) {
    return true;
  }

  const subjects = structure.subjects.filter((subject) => isInPart({ part: name, subject }));

  return (
    subjects.length > 0 &&
    subjects.every((subject) =>
      isWrittenTestInPart({
        part: subject.name === name ? findSubjectNamedPlace({ structure, subject }) : name,
        structure,
        subject,
      }),
    )
  );
}

export function listObjectiveSubjectParts(input: {
  structure: ExamStructure;
  subject: NamedSubject;
}): (string | null)[] {
  const groups = listOrderedSubjectGroups(input);
  const parts = groups.length === 0 ? [null] : groups;

  return parts.filter(
    (part) =>
      !isWrittenTestInPart({ ...input, part }) &&
      (namesObjectiveSitting({ part, structure: input.structure }) ||
        !input.structure.mock?.sections.some(
          (section) => section.kind === "written" && section.name === part,
        )),
  );
}

export function getQuestionGroup(input: {
  structure: ExamStructure;
  subject: NamedSubject;
}): string | null {
  const { structure, subject } = input;
  const [home, ...others] = listSubjectParts(subject);

  if (others.length === 0) {
    return home ?? null;
  }

  const objective = listObjectiveSubjectParts(input);

  if (subject.questions !== null && home && objective.includes(home)) {
    return home;
  }

  return (
    objective.find(
      (part) => part !== null && getPartQuestions({ name: part, structure }) !== null,
    ) ??
    objective[0] ??
    null
  );
}

export function isWrittenOnly(input: { structure: ExamStructure; subject: NamedSubject }): boolean {
  return listObjectiveSubjectParts(input).length === 0;
}
