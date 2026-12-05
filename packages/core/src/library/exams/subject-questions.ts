import { MS_PER_DAY } from "@zoonk/utils/date";
import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { listCountedSubjects } from "../../exams/choices/choice-groups";
import {
  getQuestionGroup,
  isWrittenOnly,
  isWrittenSubject,
} from "../../exams/mocks/written-subject";
import { type ExamStructure, type PartNumbers, type ScoredPart } from "./blueprint-contract";
import { getPartQuestions } from "./part-questions";

type Subject = ExamStructure["subjects"][number];

const RETRY_AFTER_DAYS = 30;

const MIN_SUBJECTS = 3;

const OBJECTIVE_FORMATS: ReadonlySet<ExamStructure["formats"][number]["kind"]> = new Set([
  "multipleChoice",
  "trueFalse",
]);

type PastQuestions = NonNullable<ExamStructure["pastQuestions"]>;

function findCount({
  past,
  subject,
}: {
  past: PastQuestions | null | undefined;
  subject: Subject;
}) {
  const name = normalizeString(subject.name);
  return past?.subjects.find((item) => normalizeString(item.name) === name);
}

function findPastCount({ structure, subject }: { structure: ExamStructure; subject: Subject }) {
  return findCount({ past: structure.pastQuestions, subject });
}

export function countsEverySubject({
  past,
  subjects,
}: {
  past: PastQuestions;
  subjects: readonly Subject[];
}): boolean {
  return subjects.every((subject) => findCount({ past, subject }));
}

export function listSubjectParts(
  subject: Pick<Subject, "group" | "otherGroups">,
): (string | null)[] {
  const groups = listSubjectGroups(subject);
  return groups.length > 0 ? groups : [null];
}

type SubjectPart = { part: string | null; structure: ExamStructure; subject: Subject };

export function findQualifyingPlace({
  part,
  structure,
  subject,
}: SubjectPart): ScoredPart | undefined {
  const home = listSubjectParts(subject)[0];

  const qualifying = (name: string | null) =>
    structure.mock?.scoring.parts?.find((entry) => entry.qualifying && entry.name === name);

  return (part === home ? qualifying(subject.name) : undefined) ?? qualifying(part);
}

export function findSubjectPartNumbers({
  part,
  subject,
}: Pick<SubjectPart, "part" | "subject">): PartNumbers | undefined {
  return subject.partNumbers?.find((entry) => entry.part === part);
}

function getStatedSubjectQuestions({ part, structure, subject }: SubjectPart): number | null {
  return (
    findSubjectPartNumbers({ part, subject })?.questions ??
    (part === getQuestionGroup({ structure, subject }) ? subject.questions : null)
  );
}

export function getSubjectQuestions({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): number | null {
  const places = listSubjectParts(subject);

  const counted = places.filter((part) => !findQualifyingPlace({ part, structure, subject }));

  const counts = (counted.length > 0 ? counted : places).map((part) =>
    getStatedSubjectQuestions({ part, structure, subject }),
  );

  if (counts.every((count) => count !== null)) {
    return counts.reduce((sum, count) => sum + count, 0);
  }

  return places.length === 1 && !isWrittenOnly({ structure, subject })
    ? (findPastCount({ structure, subject })?.questions ?? null)
    : null;
}

export function isWrittenTestInPart({ part, structure, subject }: SubjectPart): boolean {
  const ownTest = isWrittenSubject({ structure, subject: { ...subject, group: null } });
  const partQuestions = part === null ? null : getPartQuestions({ name: part, structure });
  const stated = getStatedSubjectQuestions({ part, structure, subject });

  if (ownTest) {
    return part === null || part === subject.group || (partQuestions === null && stated === null);
  }

  return (
    partQuestions === null &&
    stated === null &&
    isWrittenSubject({ structure, subject: { ...subject, group: part } })
  );
}

function getNoticeQuestions(input: SubjectPart) {
  const { part, structure, subject } = input;

  return (
    getStatedSubjectQuestions(input) ??
    (part === listSubjectParts(subject)[0]
      ? getPartQuestions({ name: subject.name, structure })
      : null)
  );
}

function isInsideAnother({ structure, subject }: { structure: ExamStructure; subject: Subject }) {
  return Boolean(subject.partOf) && structure.subjects.some((item) => item.name === subject.partOf);
}

/** A choice's options share one place: a candidate takes only one of them. */
function splitPartQuestions({ part, structure, subject }: SubjectPart): number | null {
  const total = part === null ? null : getPartQuestions({ name: part, structure });

  if (
    total === null ||
    isWrittenTestInPart({ part, structure, subject }) ||
    isInsideAnother({ structure, subject })
  ) {
    return null;
  }

  const siblings = structure.subjects.filter(
    (item) =>
      listSubjectParts(item).includes(part) &&
      !isWrittenTestInPart({ part, structure, subject: item }) &&
      !isInsideAnother({ structure, subject: item }),
  );

  const places = listCountedSubjects({ choiceGroups: structure.choiceGroups, subjects: siblings });
  const counts = places.map((item) => getNoticeQuestions({ part, structure, subject: item }));

  const open = counts.filter((count) => count === null).length;
  const left = total - counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);

  return open > 0 && left > 0 ? left / open : null;
}

export function isCountedByNotice({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): boolean {
  return listSubjectParts(subject).some((part) => {
    const input = { part, structure, subject };
    return getNoticeQuestions(input) !== null || splitPartQuestions(input) !== null;
  });
}

/** For planning: may be a fraction of its test's stated count, so never show it as the notice's. */
export function getPlannedSubjectQuestions({
  structure,
  subject,
  part = getQuestionGroup({ structure, subject }),
}: {
  part?: string | null;
  structure: ExamStructure;
  subject: Subject;
}): number | null {
  const input = { part, structure, subject };

  return (
    getNoticeQuestions(input) ??
    splitPartQuestions(input) ??
    (part === getQuestionGroup({ structure, subject }) && !isWrittenOnly({ structure, subject })
      ? (findPastCount({ structure, subject })?.questions ?? null)
      : null)
  );
}

/** The edition's label is a lookup's own words: the exam's name in it is spelled as the exam is ("Enem 2025" → "ENEM 2025"). */
function spellExamName({ edition, examName }: { edition: string; examName: string }): string {
  const name = new RegExp(
    String.raw`(?<![\p{L}\p{N}])${RegExp.escape(examName)}(?![\p{L}\p{N}])`,
    "iu",
  );

  return edition.replace(name, examName);
}

export function getPastQuestionsSource({
  examName,
  structure,
}: {
  examName: string;
  structure: ExamStructure;
}): { edition: string | null; title: string | null; url: string } | null {
  const past = structure.pastQuestions;

  const counted =
    past?.source &&
    structure.subjects.some(
      (subject) =>
        subject.questions === null &&
        listSubjectParts(subject).length === 1 &&
        !isWrittenOnly({ structure, subject }) &&
        findPastCount({ structure, subject }),
    );

  if (!counted || !past.source) {
    return null;
  }

  return {
    edition: past.edition && spellExamName({ edition: past.edition, examName }),
    ...past.source,
  };
}

function isRecent({ checkedAt, now }: { checkedAt: string; now: Date }): boolean {
  return now.getTime() - new Date(checkedAt).getTime() < RETRY_AFTER_DAYS * MS_PER_DAY;
}

export function needsPastQuestions({
  now,
  structure,
}: {
  now: Date;
  structure: ExamStructure;
}): boolean {
  const { pastQuestions, subjects } = structure;

  const isWeighed = subjects.some(
    (subject) => subject.questions !== null || subject.weight !== null,
  );

  const isObjective = structure.formats.some((format) => OBJECTIVE_FORMATS.has(format.kind));

  if (subjects.length < MIN_SUBJECTS || isWeighed || !isObjective) {
    return false;
  }

  if (!pastQuestions) {
    return true;
  }

  return (
    !countsEverySubject({ past: pastQuestions, subjects }) &&
    !isRecent({ checkedAt: pastQuestions.checkedAt, now })
  );
}

export function orderByQuestions<T extends { group?: string | null; questions: number | null }>(
  subjects: readonly T[],
): T[] {
  const isCounted = subjects.every((subject) => subject.questions !== null);
  const isGrouped = subjects.some((subject) => subject.group);

  if (!isCounted || isGrouped) {
    return [...subjects];
  }

  return subjects.toSorted((first, second) => (second.questions ?? 0) - (first.questions ?? 0));
}
