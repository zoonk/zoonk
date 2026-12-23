import { type TestSkillAnswers } from "./_utils/placement-evidence";
import { MAX_SUBJECT_QUESTIONS, type SittingKind, hasUnknownStreak } from "./focus-test-rules";
import { type FocusTestRecord } from "./focus-test-state";
import { type TestSubject } from "./focus-test-subjects";
import { type SkillStatuses, isOpen } from "./placement-status";

export type SubjectProgress = TestSubject & {
  /** Test answers on each of its plan areas, in the order of `areas`. */
  areaAnswers: number[];
  asked: number;
  dontKnow: number;
  /** One of its test answers was wrong or "I don't know yet". */
  missed: boolean;
  right: number;
  /** Its answers in the open sitting. */
  sittingAnswers: number;
};

type SittingProgress = {
  answered: number;
  id: string;
  kind: SittingKind;
  left: number;
  manyUnknown: boolean;
  questions: number;
};

export type TestProgress = {
  /** Answers since this goal's test started; its subjects also count ones from other goals. */
  answers: number;
  sitting: SittingProgress | null;
  subjects: SubjectProgress[];
};

type AnswerPlace = { area: string | null; subject: string | null };

function toSubjectProgress({
  placeOf,
  subject,
  testSkills,
}: {
  placeOf: (skillId: string) => AnswerPlace;
  subject: TestSubject;
  testSkills: readonly TestSkillAnswers[];
}): SubjectProgress {
  const isOwn = (answer: TestSkillAnswers) => placeOf(answer.skillId).subject === subject.key;
  const own = testSkills.filter((answer) => isOwn(answer));

  return {
    ...subject,
    areaAnswers: subject.areas.map((area) =>
      own
        .filter((answer) => placeOf(answer.skillId).area === area)
        .reduce((sum, answer) => sum + answer.answered, 0),
    ),
    asked: own.reduce((sum, answer) => sum + answer.answered, 0),
    dontKnow: own.reduce((sum, answer) => sum + answer.dontKnow, 0),
    missed: own.some((answer) => answer.right < answer.answered),
    right: own.reduce((sum, answer) => sum + answer.right, 0),
    sittingAnswers: own.reduce((sum, answer) => sum + answer.sittingAnswers, 0),
  };
}

/**
 * `placeOf` says which subject and plan area a skill's answers count for. `sittingOutcomes` holds
 * every answer in the open sitting, oldest first, even on a topic a re-plan has since dropped,
 * since saving an answer counts those too.
 */
export function getTestProgress({
  answers,
  sittingOutcomes,
  placeOf,
  record,
  subjects,
  testSkills,
}: {
  answers: number;
  placeOf: (skillId: string) => AnswerPlace;
  record: FocusTestRecord | null;
  subjects: readonly TestSubject[];
  testSkills: readonly TestSkillAnswers[];
  sittingOutcomes: readonly ("correct" | "dontKnow" | "wrong")[];
}): TestProgress {
  const sittingAnswers = sittingOutcomes.length;
  const sitting = record?.sitting ?? null;

  return {
    answers,
    sitting: sitting && {
      answered: sitting.end ? sitting.answered : sittingAnswers,
      id: sitting.id,
      kind: sitting.kind,
      left: sitting.end ? 0 : Math.max(0, sitting.questions - sittingAnswers),
      manyUnknown: hasUnknownStreak(sittingOutcomes),
      questions: sitting.questions,
    },
    subjects: subjects.map((subject) => toSubjectProgress({ placeOf, subject, testSkills })),
  };
}

/**
 * The plan areas to ask now: subjects with no answer first, then the heaviest, then the notice's
 * order, leaving out what quick questions can't check and a subject asked four times this sitting.
 */
export function getAreaOrder(subjects: readonly SubjectProgress[], firstSitting = false): string[] {
  return subjects
    .map((subject, index) => ({ index, subject }))
    .filter(
      ({ subject }) => subject.part === null && subject.sittingAnswers < MAX_SUBJECT_QUESTIONS,
    )
    .toSorted(
      (a, b) =>
        (firstSitting ? a.subject.sittingAnswers - b.subject.sittingAnswers : 0) ||
        Math.min(a.subject.asked, 1) - Math.min(b.subject.asked, 1) ||
        b.subject.share - a.subject.share ||
        a.index - b.index,
    )
    .flatMap(({ subject }) =>
      subject.areas
        .map((area, index) => ({ answers: subject.areaAnswers[index] ?? 0, area }))
        .toSorted((a, b) => a.answers - b.answers)
        .map(({ area }) => area),
    );
}

/** The plan areas of the subjects quick questions can check that have no test answer yet. */
function listUnaskedAreas({
  areaOf,
  subjects,
  testSkills,
}: {
  areaOf: (skillId: string) => string | null;
  subjects: readonly TestSubject[];
  testSkills: readonly TestSkillAnswers[];
}): Set<string> {
  const answered = new Set(testSkills.map((answer) => areaOf(answer.skillId)));

  return new Set(
    subjects
      .filter(
        (subject) => subject.part === null && !subject.areas.some((area) => answered.has(area)),
      )
      .flatMap((subject) => subject.areas),
  );
}

/** An inferred starting point cannot replace a subject's own test answer. */
export function getTestQuestionStatuses({
  areaOf,
  statuses,
  subjects,
  testSkills,
}: {
  areaOf: (skillId: string) => string | null;
  statuses: SkillStatuses;
  subjects: readonly TestSubject[];
  testSkills: readonly TestSkillAnswers[];
}): SkillStatuses {
  const unasked = listUnaskedAreas({ areaOf, subjects, testSkills });

  return new Map(
    [...statuses].map(([skillId, status]) => [
      skillId,
      unasked.has(areaOf(skillId) ?? "") && !isOpen(status) ? "unsure" : status,
    ]),
  );
}
