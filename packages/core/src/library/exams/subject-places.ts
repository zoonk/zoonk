import { listCountedSubjects } from "../../exams/choices/choice-groups";
import { findSubjectNamedPlace, isWrittenTestInPart } from "../../exams/mocks/written-subject";
import { type ExamStructure } from "./blueprint-contract";
import {
  getPartMaxPoints,
  getPartPointsPerQuestion,
  getPointsPerQuestion,
  pickPartRows,
} from "./part-points";
import { listSubjectParts } from "./subject-membership";
import {
  findQualifyingPlace,
  getNoticeQuestions,
  getPlannedSubjectQuestions,
} from "./subject-questions";
import { getStatedSubjectPoints } from "./subject-stated-points";

type Subject = ExamStructure["subjects"][number];

type SubjectPart = { part: string | null; structure: ExamStructure; subject: Subject };

export type SubjectPlace = {
  part: string | null;
  points: number | null;
  questions: number | null;
  /** Whether the points come from the notice's own numbers rather than an even split or a past count. */
  stated: boolean;
  /**
   * Its points only count questions, at one each, since the notice never says what one is worth.
   */
  unvalued: boolean;
};

function hasQuestionWorth({ part, structure, subject }: SubjectPart): boolean {
  const { marking = [], parts } = structure.mock?.scoring ?? {};
  const statesMax = parts?.some((entry) => entry.name === part && entry.maxPoints !== null);

  return (
    pickPartRows({ marking, names: [subject.name, part] }).length > 0 ||
    // Without a stated maximum, a part's points per question are only the default of one.
    Boolean(statesMax && part && getPartPointsPerQuestion({ name: part, structure }) !== null)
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
  const own = part === findSubjectNamedPlace({ structure, subject }) ? subject.name : null;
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

  const members = listCountedSubjects({
    all: structure.subjects,
    choiceGroups: structure.choiceGroups,
    subjects: siblings,
  });

  const valued = members.map((member) => {
    const input = { part, structure, subject: member };

    return {
      points:
        getStatedSubjectPoints(input) ??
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
    const statedPoints = getStatedSubjectPoints(input);
    const fromQuestions = getQuestionPoints({ ...input, questions });

    return {
      part,
      points: statedPoints ?? fromQuestions ?? getWrittenPoints(input),
      questions,
      stated:
        statedPoints !== null || (fromQuestions !== null && getNoticeQuestions(input) !== null),
      unvalued: statedPoints === null && fromQuestions !== null && !hasQuestionWorth(input),
    };
  });
}

export function listScoredSubjectPlaces({
  structure,
  subject,
  places = listSubjectPlaces({ structure, subject }),
}: {
  places?: readonly SubjectPlace[];
  structure: ExamStructure;
  subject: Subject;
}): SubjectPlace[] {
  return places.filter(({ part }) => !findQualifyingPlace({ part, structure, subject }));
}
