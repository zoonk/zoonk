import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { namesMatch } from "../_utils/name-match";
import { sumKnown } from "../_utils/sum-known";
import { findSubjectNamedPlace, getQuestionGroup } from "../mocks/written-subject";

/** The tests or blocks the learner's words name as a whole, such as an exam's first phase; empty when any word names something else. */
export function listNamedParts({
  examSubjects,
  structure,
}: {
  examSubjects: readonly string[];
  structure: ExamStructure;
}): string[] {
  const groups = [...new Set(structure.subjects.flatMap((subject) => listSubjectGroups(subject)))];
  const named = (said: string) => groups.find((group) => normalizeString(group) === said);
  const parts = examSubjects.map((said) => named(normalizeString(said)));

  return parts.every((part) => part !== undefined) ? [...new Set(parts)] : [];
}

type Subject = ExamStructure["subjects"][number];

/** A subject of the kept parts names only those parts, so a part left out can't count it. */
function keepPartGroups({
  parts,
  structure,
  subject,
}: {
  parts: readonly string[];
  structure: ExamStructure;
  subject: Subject;
}): Subject {
  const [group, ...others] = listSubjectGroups(subject).filter((name) => parts.includes(name));
  const { otherGroups: _others, partNumbers, partShares, ...rest } = subject;
  const numbers = partNumbers?.filter(({ part }) => parts.includes(part));
  const shares = partShares?.filter(({ part }) => parts.includes(part));
  const questionGroup = getQuestionGroup({ structure, subject });

  return {
    ...rest,
    group: group ?? null,
    questions: questionGroup === null || parts.includes(questionGroup) ? subject.questions : null,
    ...(others.length > 0 && { otherGroups: others }),
    ...(numbers && numbers.length > 0 && { partNumbers: numbers }),
    ...(shares && shares.length > 0 && { partShares: shares }),
  };
}

/**
 * A part the learner prepares as a whole keeps its own sittings and scoring, so a first phase's
 * mock still asks its questions and judges its minimum. Null when no sitting names the part.
 */
export function scopeToParts({
  kept,
  parts,
  structure,
}: {
  kept: ReadonlySet<string>;
  parts: readonly string[];
  structure: ExamStructure;
}): ExamStructure | null {
  const { mock } = structure;

  const sections = (mock?.sections ?? []).filter((section) =>
    parts.some((part) => namesMatch(part, section.name)),
  );

  if (!mock || sections.length === 0) {
    return null;
  }

  const { finalShares: _shares, ...scoring } = mock.scoring;
  const subjects = structure.subjects.filter((subject) => kept.has(subject.name));

  const owned = subjects.flatMap((subject) => {
    const place = findSubjectNamedPlace({ structure, subject });
    return place && parts.includes(place) ? [subject.name] : [];
  });

  const scoreLabels = new Set([...parts, ...owned]);
  const scored = scoring.parts?.filter((part) => scoreLabels.has(part.name));

  return {
    ...structure,
    ...(structure.pastQuestions && {
      pastQuestions: {
        ...structure.pastQuestions,
        subjects: structure.pastQuestions.subjects.filter(({ name }) =>
          subjects.some(
            (subject) =>
              normalizeString(subject.name) === normalizeString(name) &&
              listSubjectGroups(subject).every((part) => parts.includes(part)),
          ),
        ),
      },
    }),
    mock: {
      ...mock,
      scoring: {
        ...scoring,
        marking: scoring.marking?.filter((row) => row.part === null || scoreLabels.has(row.part)),
        parts: scored,
        totalMinimum: null,
      },
      sections,
      timeLimitMinutes: sumKnown(sections.map((section) => section.minutes)),
      totalQuestions:
        sumKnown(sections.map((section) => section.questions)) ??
        sumKnown(
          (scored ?? []).filter((part) => parts.includes(part.name)).map((part) => part.questions),
        ),
    },
    subjects: subjects.map((subject) => keepPartGroups({ parts, structure, subject })),
  };
}
