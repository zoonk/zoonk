import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { listCountedSubjects } from "../../exams/choices/choice-groups";
import { type ExamStructure } from "./blueprint-contract";
import {
  getPartMaxPoints,
  getPartPointsPerQuestion,
  getPointsPerQuestion,
  pickPartRows,
} from "./part-points";
import {
  findSubjectPartNumbers,
  getPlannedSubjectQuestions,
  isWrittenTestInPart,
  listSubjectParts,
} from "./subject-questions";

type Subject = ExamStructure["subjects"][number];

type SubjectPart = { part: string | null; structure: ExamStructure; subject: Subject };

export type SubjectPlace = { part: string | null; questions: number | null; points: number | null };

function getStatedPoints({ part, structure, subject }: SubjectPart): number | null {
  const scoring = structure.mock?.scoring;
  const own = scoring?.parts?.find((entry) => entry.name === subject.name);
  const isHome = part === (listSubjectGroups(subject)[0] ?? null);

  return (
    (own && isHome ? getPartMaxPoints({ marking: scoring?.marking ?? [], part: own }) : null) ??
    findSubjectPartNumbers({ part, subject })?.maxPoints ??
    null
  );
}

function getQuestionPoints({
  part,
  questions,
  structure,
  subject,
}: SubjectPart & { questions: number | null }): number | null {
  if (questions === null || isWrittenTestInPart({ part, structure, subject })) {
    return null;
  }

  const marking = structure.mock?.scoring.marking ?? [];
  const own = part === (listSubjectGroups(subject)[0] ?? null) ? subject.name : null;
  const rows = pickPartRows({ marking, names: [own, part] });

  const fromPart =
    part && !marking.some((row) => own !== null && row.part === own)
      ? getPartPointsPerQuestion({ name: part, structure })
      : null;

  const average = rows.reduce((sum, row) => sum + row.points, 0) / Math.max(1, rows.length);
  return questions * (fromPart ?? getPointsPerQuestion(rows) ?? average);
}

function getWrittenPoints({ part, structure, subject }: SubjectPart): number | null {
  const scoring = structure.mock?.scoring;
  const scored = scoring?.parts?.find((entry) => entry.name === part);

  if (!scored || !isWrittenTestInPart({ part, structure, subject })) {
    return null;
  }

  const siblings = structure.subjects.filter((member) => listSubjectParts(member).includes(part));
  const members = listCountedSubjects({ choiceGroups: structure.choiceGroups, subjects: siblings });

  const valued = members.map((member) => {
    const input = { part, structure, subject: member };

    return {
      points:
        getStatedPoints(input) ??
        getQuestionPoints({ ...input, questions: getPlannedSubjectQuestions(input) }),
      written: isWrittenTestInPart(input),
    };
  });

  const max = valued.every((member) => member.written)
    ? getPartMaxPoints({ marking: scoring?.marking ?? [], part: scored })
    : scored.maxPoints;

  if (max === null || valued.some((member) => !member.written && member.points === null)) {
    return null;
  }

  const remaining = max - valued.reduce((sum, member) => sum + (member.points ?? 0), 0);
  const open = valued.filter((member) => member.written && member.points === null).length;
  return remaining >= 0 && open > 0 ? remaining / open : null;
}

/** Question counts used for mock quotas may divide the paper's count evenly, including fractions. */
export function listSubjectPlaces({
  structure,
  subject,
}: {
  structure: ExamStructure;
  subject: Subject;
}): SubjectPlace[] {
  return listSubjectParts(subject).map((part) => {
    const input = { part, structure, subject };
    const questions = getPlannedSubjectQuestions(input);

    return {
      part,
      points:
        getStatedPoints(input) ??
        getQuestionPoints({ ...input, questions }) ??
        getWrittenPoints(input),
      questions,
    };
  });
}
