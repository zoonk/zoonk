import { type ExamReadingFindings } from "@zoonk/ai/tasks/research/check-exam-reading";
import { type ReadingCorrection } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { toNameWords } from "@zoonk/utils/name-words";
import { nameOverlap, namesMatch } from "../../exams/_utils/name-match";
import { listChoiceGroups, listCountedSubjects } from "../../exams/choices/choice-groups";
import { isWrittenOnly, isWrittenSubject } from "../../exams/mocks/written-subject";
import {
  type BlueprintContent,
  type ExamStructure,
  type ReadingProblem,
} from "./blueprint-contract";
import { type ExtractionDocument } from "./blueprint-passages";
import { isPassageInDocument } from "./passage-check";
import { toTopicKey } from "./topic-key";

const MIN_OVERLAP = 0.5;

type Subject = BlueprintContent["structure"]["subjects"][number];

function isNamed({
  name,
  subject,
}: {
  name: string;
  subject: Pick<Subject, "name" | "shortName">;
}): boolean {
  return [subject.name, subject.shortName].some(
    (other) => other && (namesMatch(name, other) || nameOverlap(name, other) > MIN_OVERLAP),
  );
}

/** By its exact name first: two versions of one discipline ("Raciocínio Lógico (TI)") share words. */
function findSubject({ content, name }: { content: BlueprintContent; name: string }) {
  const { subjects } = content.structure;
  const named = subjects.filter((subject) => isNamed({ name, subject }));

  return (
    subjects.find((subject) => subject.name === name) ?? (named.length === 1 ? named[0] : undefined)
  );
}

/**
 * The reading already has it: one of its subjects, a heading it grouped a subject's syllabus under,
 * such as a specialty's disciplines, or a whole item of an option's own syllabus, as when each
 * discipline of a specialty is one. A subject every candidate sits can share a topic's name with
 * another ("Estatística" in "Matemática"), so its topics say nothing.
 */
function isReadSubject({ name, structure }: { name: string; structure: ExamStructure }): boolean {
  return structure.subjects.some(
    (subject) =>
      isNamed({ name, subject }) ||
      (subject.topicGroups ?? []).some((group) => isHeadingOf({ heading: group.name, name })) ||
      (Boolean(subject.choiceGroup) &&
        subject.topics.some((topic) => toTopicKey(topic) === toTopicKey(name))),
  );
}

/** Every word of the name is in the heading: "Procedure" doesn't hold a "Criminal Procedure" paper. */
function isHeadingOf({ heading, name }: { heading: string; name: string }): boolean {
  return toNameWords(name).length <= toNameWords(heading).length && namesMatch(name, heading);
}

/** Stored problems a re-read is told about, without a subject the stored reading already has. */
export function listOpenProblems({
  problems,
  structure,
}: {
  problems: readonly ReadingProblem[];
  structure: ExamStructure;
}): ReadingProblem[] {
  return problems.filter(
    (problem) =>
      problem.kind !== "missingSubject" || !isReadSubject({ name: problem.name, structure }),
  );
}

function toCitation({
  documents,
  finding,
}: {
  documents: readonly ExtractionDocument[];
  finding: { document: number; passage: string };
}) {
  const document = documents[finding.document - 1];

  return document?.text && isPassageInDocument({ passage: finding.passage, text: document.text })
    ? { passage: finding.passage, sourceId: document.sourceId }
    : null;
}

function hasNumber({ passage, questions }: { passage: string; questions: number }): boolean {
  return new RegExp(`(?<!\\d)${questions}(?!\\d)`, "u").test(passage);
}

function toMissingSubjects({
  content,
  documents,
  findings,
}: {
  content: BlueprintContent;
  documents: readonly ExtractionDocument[];
  findings: ExamReadingFindings;
}): ReadingProblem[] {
  return findings.missingSubjects.flatMap((finding) => {
    const citation = toCitation({ documents, finding });

    return citation && !isReadSubject({ name: finding.name, structure: content.structure })
      ? [{ citation, kind: "missingSubject" as const, name: finding.name }]
      : [];
  });
}

function toMissingCounts({
  checked,
  content,
  documents,
  findings,
}: {
  checked: readonly { name: string }[];
  content: BlueprintContent;
  documents: readonly ExtractionDocument[];
  findings: ExamReadingFindings;
}): ReadingProblem[] {
  return findings.statedCounts.flatMap((finding) => {
    const name = checked[finding.subject - 1]?.name;
    const subject = name ? findSubject({ content, name }) : undefined;
    const citation = toCitation({ documents, finding });

    if (!subject || !citation || subject.questions === finding.questions) {
      return [];
    }

    return hasNumber({ passage: finding.passage, questions: finding.questions })
      ? [
          {
            citation,
            kind: "missingCount" as const,
            questions: finding.questions,
            subject: subject.name,
          },
        ]
      : [];
  });
}

function listObjectiveCounts(structure: BlueprintContent["structure"]): Subject[] {
  return listCountedSubjects(structure).filter((subject) => !isWrittenOnly({ structure, subject }));
}

/**
 * Subjects outside any choice that each hold all the exam's questions, so no candidate can sit
 * them all: an exam taken in one of several whole versions (a discipline each) read as compulsory
 * subjects. Code never turns them into a choice, since equal counts prove only the contradiction.
 */
export function findWholeExamSubjects(content: BlueprintContent): ReadingProblem | null {
  const { edition, structure } = content;
  const total = structure.mock?.totalQuestions ?? edition.questionCount;

  const whole = listObjectiveCounts(structure).filter(
    (subject) => !subject.choiceGroup && subject.questions === total,
  );

  return total !== null && whole.length > 1
    ? { kind: "wholeExamSubjects", subjects: whole.map((subject) => subject.name), total }
    : null;
}

/**
 * Counts that don't add up to the exam's questions, or already outnumber them before the unknown
 * ones: a reading that contradicts itself, such as specialties read as tests every candidate sits.
 */
function findCountsOffTotal(content: BlueprintContent): ReadingProblem | null {
  const { edition, structure } = content;
  const total = structure.mock?.totalQuestions ?? edition.questionCount;

  if (total === null || findWholeExamSubjects(content)) {
    return null;
  }

  const sums = listCandidateSubjects(structure).flatMap((subjects) => {
    const counts = subjects.map((subject) => subject.questions);
    const sum = counts.reduce<number>((all, count) => all + (count ?? 0), 0);
    const isOff = counts.length > 0 && (counts.includes(null) ? sum > total : sum !== total);
    return isOff ? [sum] : [];
  });

  const [sum] = sums;
  return sum === undefined ? null : { kind: "countsOffTotal", sum, total };
}

/**
 * The subjects each candidate sits: one list per option of a choice that changes what else its
 * candidates sit (`onlyFor`), so a subject that leaves out an option that sits it falls short.
 */
function listCandidateSubjects(structure: BlueprintContent["structure"]): Subject[][] {
  const tying = listChoiceGroups(structure).filter(
    (group) =>
      group.take === 1 &&
      structure.subjects.some((subject) =>
        group.options.some((option) => subject.onlyFor?.includes(option.name)),
      ),
  );

  if (tying.length === 0) {
    return [listObjectiveCounts(structure)];
  }

  return tying.flatMap((group) =>
    group.options.map((option) =>
      listObjectiveCounts({
        ...structure,
        subjects: [option, ...structure.subjects.filter((subject) => subject !== option)],
      }),
    ),
  );
}

function findTotalProblems(content: BlueprintContent): ReadingProblem[] {
  const whole = findWholeExamSubjects(content);
  const off = findCountsOffTotal(content);
  return [...(whole ? [whole] : []), ...(off ? [off] : [])];
}

type ReadFacts = {
  dates: readonly { kind: string }[];
  mock: { scoring: { scale?: object | null } } | null;
  subjects: readonly { name: string; topics: readonly string[] }[];
};

function hasExamDate(dates: readonly { kind: string }[]): boolean {
  return dates.some((date) => date.kind === "exam");
}

function findUnconfirmed({ content, read }: { content: BlueprintContent; read: ReadFacts }) {
  const { edition, structure } = content;
  const problems: ReadingProblem[] = [];

  if (read.mock?.scoring.scale && !structure.mock?.scoring.scale) {
    problems.push({ kind: "unconfirmed", part: "scale", subject: null });
  }

  if (hasExamDate(read.dates) && !hasExamDate(edition.dates)) {
    problems.push({ kind: "unconfirmed", part: "examDate", subject: null });
  }

  const topicless = read.subjects.filter(
    (subject) =>
      subject.topics.length > 0 &&
      structure.subjects.some(
        (kept) =>
          kept.name === subject.name &&
          kept.topics.length === 0 &&
          !isWrittenSubject({ structure, subject: kept }),
      ),
  );

  return [
    ...problems,
    ...topicless.map((subject) => ({
      kind: "unconfirmed" as const,
      part: "topics" as const,
      subject: subject.name,
    })),
  ];
}

export function findReadingProblems({
  checked,
  content,
  documents,
  findings,
  read,
}: {
  checked: readonly { name: string }[];
  content: BlueprintContent;
  documents: readonly ExtractionDocument[];
  findings: ExamReadingFindings;
  read?: ReadFacts;
}): ReadingProblem[] {
  return [
    ...toMissingSubjects({ content, documents, findings }),
    ...toMissingCounts({ checked, content, documents, findings }),
    ...findTotalProblems(content),
    ...(read ? findUnconfirmed({ content, read }) : []),
  ];
}

/** A reading that contradicts itself in a way only another reading can fix. */
export function isContradiction(problem: ReadingProblem): boolean {
  return problem.kind === "wholeExamSubjects" || problem.kind === "countsOffTotal";
}

export function toReadingCorrections({
  documents,
  problem,
}: {
  documents: readonly Pick<ExtractionDocument, "sourceId">[];
  problem: ReadingProblem;
}): ReadingCorrection[] {
  if (
    problem.kind === "countsOffTotal" ||
    problem.kind === "unconfirmed" ||
    problem.kind === "wholeExamSubjects"
  ) {
    return [problem];
  }

  const document = documents.findIndex((item) => item.sourceId === problem.citation.sourceId) + 1;

  if (document === 0) {
    return [];
  }

  return problem.kind === "missingSubject"
    ? [{ document, kind: problem.kind, name: problem.name, passage: problem.citation.passage }]
    : [
        {
          document,
          kind: problem.kind,
          passage: problem.citation.passage,
          questions: problem.questions,
          subject: problem.subject,
        },
      ];
}
