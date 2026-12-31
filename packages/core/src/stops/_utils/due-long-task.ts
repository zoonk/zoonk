import { addDays, daysBetween } from "@zoonk/utils/calendar-day";
import { FINAL_STRETCH_DAYS } from "../../exams/final-stretch/final-stretch-rules";
import { getStartOfWeek } from "../../plans/path/plan-date";
import { type MockCadence, type WrittenCadence } from "../../plans/path/plan-state";
import { type LongTaskKind } from "../../sessions/block-identity";

/** So close to the exam, a full paper or an essay would take the place of rest. */
export const REST_DAYS = 3;

/** Before it, a learner has seen too little of the exam for a full paper, or to have much to write. */
const FIRST_LONG_TASK_AFTER = 15;
const LESSONS_BETWEEN_MOCKS = 30;

/** About how many lessons apart writing practice comes for a learner who asked for it all along. */
export const LESSONS_BETWEEN_ESSAYS: Record<Exclude<WrittenCadence, "finalWeeks">, number> = {
  biweekly: 30,
  weekly: 15,
};

export const DAYS_BETWEEN_ESSAYS = 7;

/**
 * When a plan starts asking for written answers: the exam's last 30 days, or the second half of a
 * shorter wait for it. Null while the exam has no date.
 */
export function getWritingStart({
  createdAt,
  targetDate,
}: {
  createdAt: Date;
  targetDate: Date | null;
}): Date | null {
  if (!targetDate) {
    return null;
  }

  const half = Math.ceil(daysBetween(createdAt, targetDate) / 2);
  return addDays(targetDate, -Math.min(FINAL_STRETCH_DAYS, half));
}

/** Null for `finalWeeks`, which comes by the exam's date instead. */
export function getLessonsBetweenEssays(cadence: WrittenCadence): number | null {
  return cadence === "finalWeeks" ? null : LESSONS_BETWEEN_ESSAYS[cadence];
}

/** `localDate` is the learner's day, as a UTC-midnight label. */
export type LongTaskRecord = { kind: LongTaskKind; lessons: number; localDate: Date };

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

type DueInput = {
  daysToExam: number | null;
  records: readonly LongTaskRecord[];
  studied: number;
  today: Date;
};

function isMockDue({
  cadence,
  daysToExam,
  records,
  studied,
  today,
}: DueInput & { cadence: MockCadence }): boolean {
  const mocks = records.filter((record) => record.kind !== "essay");
  const isFinalStretch = daysToExam !== null && daysToExam <= FINAL_STRETCH_DAYS;

  if (cadence === "off") {
    return false;
  }

  return cadence === "weekly" || (isFinalStretch && studied >= FIRST_LONG_TASK_AFTER)
    ? !mocks.some((record) => record.localDate >= getStartOfWeek(today))
    : isPastMark({
        every: LESSONS_BETWEEN_MOCKS,
        first: FIRST_LONG_TASK_AFTER,
        records: mocks,
        studied,
      });
}

function isEssayDue({
  cadence,
  records,
  studied,
  today,
  writingFrom,
}: Omit<DueInput, "daysToExam"> & { cadence: WrittenCadence; writingFrom: Date | null }): boolean {
  const essays = records.filter((record) => record.kind === "essay");
  const every = getLessonsBetweenEssays(cadence);

  if (every !== null) {
    return isPastMark({ every, first: every, records: essays, studied });
  }

  return (
    writingFrom !== null &&
    today >= writingFrom &&
    studied >= FIRST_LONG_TASK_AFTER &&
    essays.every(({ localDate }) => daysBetween(localDate, today) >= DAYS_BETWEEN_ESSAYS)
  );
}

/**
 * The long task that comes before a goal's next block: the first mock after 15 studied lessons,
 * however close the exam is, and one every 30 after it, once a calendar week in the exam's last 30
 * days and never in its last 3. A learner can ask for one a week (`weekly`) or none (`off`). Writing
 * takes effort and something to say, so an essay comes only close to the exam (`getWritingStart`), a
 * week apart, unless the learner asked for it all along. Never before the first lesson and never two
 * in a row: a mock wins a tie, and the essay it took the place of comes after the next block.
 */
export function getDueLongTask({
  daysToExam,
  essayCadence,
  mockCadence,
  mocksAllowed,
  records,
  studied,
  today,
  writingFrom,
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
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
  /** The first day an essay comes on its own (`getWritingStart`). */
  writingFrom: Date | null;
}): LongTaskKind | null {
  if (
    studied < 1 ||
    (daysToExam !== null && daysToExam <= REST_DAYS) ||
    records.some((record) => record.lessons === studied)
  ) {
    return null;
  }

  if (isMockDue({ cadence: mockCadence, daysToExam, records, studied, today })) {
    return mocksAllowed ? "mock" : "test";
  }

  return essayCadence && isEssayDue({ cadence: essayCadence, records, studied, today, writingFrom })
    ? "essay"
    : null;
}
