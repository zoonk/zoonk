import { FINAL_STRETCH_DAYS } from "../../exams/final-stretch/final-stretch-rules";
import { type MockCadence, type WrittenCadence } from "../../plans/path/plan-state";
import { type LongTaskKind } from "../../sessions/block-identity";

/** So close to the exam, a full paper would take the place of rest. */
export const NO_MOCK_DAYS = 3;

const FIRST_MOCK_AFTER = 15;
const LESSONS_BETWEEN_MOCKS = 30;

/** About how many lessons apart writing practice comes, as a learner counts them. */
export const LESSONS_BETWEEN_ESSAYS: Record<Exclude<WrittenCadence, "finalWeeks">, number> = {
  biweekly: 30,
  weekly: 15,
};

/** Null for `finalWeeks`, which comes by the exam's date instead. */
export function getLessonsBetweenEssays(cadence: WrittenCadence): number | null {
  return cadence === "finalWeeks" ? null : LESSONS_BETWEEN_ESSAYS[cadence];
}

export type LongTaskRecord = { kind: LongTaskKind; lessons: number; thisWeek: boolean };

function isPastMark({
  every,
  first,
  records,
  studied,
}: {
  every: number;
  first: number;
  records: readonly LongTaskRecord[];
  studied: number;
}): boolean {
  const mark = first + Math.floor((studied - first) / every) * every;
  return studied >= first && records.every((record) => record.lessons < mark);
}

function isFinalStretch(daysToExam: number | null): boolean {
  return daysToExam !== null && daysToExam <= FINAL_STRETCH_DAYS;
}

type DueInput = { daysToExam: number | null; records: readonly LongTaskRecord[]; studied: number };

function isMockDue({
  cadence,
  daysToExam,
  records,
  studied,
}: DueInput & { cadence: MockCadence }): boolean {
  const mocks = records.filter((record) => record.kind !== "essay");

  if (cadence === "off" || (daysToExam !== null && daysToExam <= NO_MOCK_DAYS)) {
    return false;
  }

  return cadence === "weekly" || (isFinalStretch(daysToExam) && studied >= FIRST_MOCK_AFTER)
    ? !mocks.some((record) => record.thisWeek)
    : isPastMark({
        every: LESSONS_BETWEEN_MOCKS,
        first: FIRST_MOCK_AFTER,
        records: mocks,
        studied,
      });
}

function isEssayDue({
  cadence,
  daysToExam,
  records,
  studied,
}: DueInput & { cadence: WrittenCadence }): boolean {
  const essays = records.filter((record) => record.kind === "essay");
  const every = getLessonsBetweenEssays(cadence);

  if (daysToExam !== null && daysToExam <= 0) {
    return false;
  }

  return every === null
    ? isFinalStretch(daysToExam) && !essays.some((record) => record.thisWeek)
    : isPastMark({ every, first: every, records: essays, studied });
}

/**
 * The long task that comes before a goal's next block: the first mock after 15 studied lessons,
 * however close the exam is, and one every 30 after it, once a calendar week in the exam's last 30
 * days and never in its last 3. A learner can ask for one a week (`weekly`) or none (`off`). Never
 * before the first lesson and never two in a row: a mock wins a tie, and the essay it took the place
 * of comes after the next block.
 */
export function getDueLongTask({
  daysToExam,
  essayCadence,
  mockCadence,
  mocksAllowed,
  records,
  studied,
}: {
  daysToExam: number | null;
  /** Null for a goal that practises no written answer. */
  essayCadence: WrittenCadence | null;
  mockCadence: MockCadence;
  /** False for a learner whose plan has no mock exams: the all-topic test comes in their place. */
  mocksAllowed: boolean;
  records: readonly LongTaskRecord[];
  /** Lessons of the plan studied for the first time: the known ones don't count. */
  studied: number;
}): LongTaskKind | null {
  if (studied < 1 || records.some((record) => record.lessons === studied)) {
    return null;
  }

  if (isMockDue({ cadence: mockCadence, daysToExam, records, studied })) {
    return mocksAllowed ? "mock" : "test";
  }

  return essayCadence && isEssayDue({ cadence: essayCadence, daysToExam, records, studied })
    ? "essay"
    : null;
}
