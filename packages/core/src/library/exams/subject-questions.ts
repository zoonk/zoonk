import { MS_PER_DAY } from "@zoonk/utils/date";
import { isInPart } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { sumKnown } from "../../exams/_utils/sum-known";
import { listCountedSubjects } from "../../exams/choices/choice-groups";
import {
  findSubjectNamedPlace,
  getQuestionGroup,
  isObjectiveSection,
  isWrittenOnly,
  isWrittenTestInPart,
} from "../../exams/mocks/written-subject";
import { type ExamStructure, type ScoredPart } from "./blueprint-contract";
import { type ExamQuestionsSource } from "./blueprint-past-contract";
import { getPartQuestions } from "./part-questions";
import {
  findSubjectPartNumbers,
  findSubjectPartShare,
  listSubjectParts,
} from "./subject-membership";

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

type SubjectPart = { part: string | null; structure: ExamStructure; subject: Subject };

export function findQualifyingPlace({
  part,
  structure,
  subject,
}: SubjectPart): ScoredPart | undefined {
  const home = findSubjectNamedPlace({ structure, subject });

  const qualifying = (name: string | null) =>
    structure.mock?.scoring.parts?.find((entry) => entry.qualifying && entry.name === name);

  return (part === home ? qualifying(subject.name) : undefined) ?? qualifying(part);
}

export function getStatedSubjectQuestions({
  part,
  structure,
  subject,
}: SubjectPart): number | null {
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

  const questions = sumKnown(
    (counted.length > 0 ? counted : places).map((part) =>
      getStatedSubjectQuestions({ part, structure, subject }),
    ),
  );

  if (questions !== null) {
    return questions;
  }

  return places.length === 1 && !isWrittenOnly({ structure, subject })
    ? (findPastCount({ structure, subject })?.questions ?? null)
    : null;
}

/** The subject's count in the part as the notice states it, never one split from the part's. */
export function getNoticeQuestions(input: SubjectPart): number | null {
  const { part, structure, subject } = input;

  return (
    getStatedSubjectQuestions(input) ??
    (part === findSubjectNamedPlace({ structure, subject })
      ? getPartQuestions({ name: subject.name, structure })
      : null)
  );
}

function isInsideAnother({ structure, subject }: { structure: ExamStructure; subject: Subject }) {
  return Boolean(subject.partOf) && structure.subjects.some((item) => item.name === subject.partOf);
}

/** The questions the notice gives the part: its scoring's count, or its objective sitting's. */
export function getPartSeats({ name, structure }: { name: string; structure: ExamStructure }) {
  return (
    getPartQuestions({ name, structure }) ??
    structure.mock?.sections.find((section) => isObjectiveSection(section) && section.name === name)
      ?.questions ??
    null
  );
}

/**
 * A sitting's count is the part's when a subject also sits elsewhere, or when the part's subjects
 * carry their official shares of it.
 */
function getSeatCount({ name, structure }: { name: string; structure: ExamStructure }) {
  const count = getPartQuestions({ name, structure });

  const isSplit = structure.subjects.some(
    (subject) =>
      isInPart({ part: name, subject }) &&
      (listSubjectParts(subject).length > 1 || findSubjectPartShare({ part: name, subject })),
  );

  return count ?? (isSplit ? getPartSeats({ name, structure }) : null);
}

/** The subjects that take the part's seats: one option of each choice, none inside another. */
export function listPartSeatSubjects({
  part,
  structure,
}: {
  part: string;
  structure: ExamStructure;
}) {
  const siblings = structure.subjects.filter(
    (item) =>
      listSubjectParts(item).includes(part) &&
      !isWrittenTestInPart({ part, structure, subject: item }) &&
      !isInsideAnother({ structure, subject: item }),
  );

  return listCountedSubjects({
    all: structure.subjects,
    choiceGroups: structure.choiceGroups,
    subjects: siblings,
  });
}

/** What's left of the part's seats, split by the subjects' official shares when each has one. */
function splitOpenSeats({
  left,
  open,
  part,
  subject,
}: {
  left: number;
  open: readonly Subject[];
  part: string;
  subject: Subject;
}): number {
  const shares = open.map((item) => findSubjectPartShare({ part, subject: item })?.share ?? null);
  const total = shares.reduce<number>((sum, share) => sum + (share ?? 0), 0);
  const own = findSubjectPartShare({ part, subject })?.share;

  return shares.every((share) => share !== null) && total > 0 && own !== undefined
    ? (left * own) / total
    : left / open.length;
}

/** A choice's options share one place: a candidate takes only one of them. */
function splitPartQuestions({ part, structure, subject }: SubjectPart): number | null {
  if (part === null) {
    return null;
  }

  const total = getSeatCount({ name: part, structure });

  if (
    total === null ||
    isWrittenTestInPart({ part, structure, subject }) ||
    isInsideAnother({ structure, subject })
  ) {
    return null;
  }

  const places = listPartSeatSubjects({ part, structure });
  const counts = places.map((item) => getNoticeQuestions({ part, structure, subject: item }));
  const open = places.filter((_, index) => counts[index] === null);
  const left = total - counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);

  return open.length > 0 && left > 0 ? splitOpenSeats({ left, open, part, subject }) : null;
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
}): ExamQuestionsSource {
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
