import { FINAL_STRETCH_DAYS } from "../../exams/final-stretch/final-stretch-rules";
import { type MockCadence, type WrittenCadence } from "../../plans/path/plan-state";
import { SET_LESSONS } from "./cut-set";

/** So close to the exam, a full paper would take the place of rest. */
export const NO_MOCK_DAYS = 3;

const FIRST_MOCK_AFTER_SETS = 5;
const SETS_BETWEEN_MOCKS = 10;

type SpacedCadence = Exclude<WrittenCadence, "finalWeeks">;

const SETS_BETWEEN_ESSAYS: Record<SpacedCadence, number> = { biweekly: 10, weekly: 5 };

/** About how many lessons apart writing practice comes, as a learner counts them. */
export const LESSONS_BETWEEN_ESSAYS: Record<SpacedCadence, number> = {
  biweekly: SETS_BETWEEN_ESSAYS.biweekly * SET_LESSONS,
  weekly: SETS_BETWEEN_ESSAYS.weekly * SET_LESSONS,
};

/** Null for `finalWeeks`, which comes by the exam's date instead. */
export function getLessonsBetweenEssays(cadence: WrittenCadence): number | null {
  return cadence === "finalWeeks" ? null : LESSONS_BETWEEN_ESSAYS[cadence];
}

export type LongTask = "essay" | "mock" | "test";

/** What a goal has had of one kind of long task. */
type TaskHistory = {
  /** The highest count of finished lesson sets one was opened after; null when none was. */
  lastAfterSets: number | null;
  /** One was opened in the learner's current calendar week, Monday to Sunday. */
  openedThisWeek: boolean;
};

/** The latest count of finished sets a task falls on, at or before `sets`; null before the first. */
function getBoundary({
  every,
  first,
  sets,
}: {
  every: number;
  first: number;
  sets: number;
}): number | null {
  return sets < first ? null : first + Math.floor((sets - first) / every) * every;
}

function isOwedAt({ boundary, last }: { boundary: number | null; last: number | null }): boolean {
  return boundary !== null && (last === null || last < boundary);
}

function isMockDue({
  cadence,
  daysToExam,
  finishedLessonSets,
  mocks,
}: {
  cadence: MockCadence;
  daysToExam: number | null;
  finishedLessonSets: number;
  mocks: TaskHistory;
}): boolean {
  if (cadence === "off" || (daysToExam !== null && daysToExam <= NO_MOCK_DAYS)) {
    return false;
  }

  if (cadence === "weekly" || (daysToExam !== null && daysToExam <= FINAL_STRETCH_DAYS)) {
    return !mocks.openedThisWeek;
  }

  return isOwedAt({
    boundary: getBoundary({
      every: SETS_BETWEEN_MOCKS,
      first: FIRST_MOCK_AFTER_SETS,
      sets: finishedLessonSets,
    }),
    last: mocks.lastAfterSets,
  });
}

function isEssayDue({
  cadence,
  daysToExam,
  essays,
  finishedLessonSets,
}: {
  cadence: WrittenCadence;
  daysToExam: number | null;
  essays: TaskHistory;
  finishedLessonSets: number;
}): boolean {
  if (daysToExam !== null && daysToExam <= 0) {
    return false;
  }

  if (cadence === "finalWeeks") {
    return daysToExam !== null && daysToExam <= FINAL_STRETCH_DAYS && !essays.openedThisWeek;
  }

  const every = SETS_BETWEEN_ESSAYS[cadence];

  return isOwedAt({
    boundary: getBoundary({ every, first: every, sets: finishedLessonSets }),
    last: essays.lastAfterSets,
  });
}

/**
 * The long task that comes before a goal's next set of lessons, checked when a set of lessons is
 * finished. A mock comes after the fifth finished set and every tenth after it, then once a
 * calendar week in the exam's last 30 days, and never in its last 3. A learner can ask for one a
 * week (`weekly`) or none (`off`). A mock wins a tie, and the essay it took the place of comes after
 * the next set.
 */
export function getDueLongTask({
  daysToExam,
  mockCadence,
  essayCadence,
  essays,
  finishedLessonSets,
  mocks,
  mocksAllowed,
}: {
  /** Whole days until the exam in the learner's zone, negative after it; null with no date. */
  daysToExam: number | null;
  /** Null for a goal that practises no written answer. */
  essayCadence: WrittenCadence | null;
  essays: TaskHistory;
  finishedLessonSets: number;
  /** Mocks and all-topic tests together, since a test stands where a mock would. */
  mocks: TaskHistory;
  mockCadence: MockCadence;
  /** False for a learner whose plan has no mock exams: the all-topic test comes at the same stops. */
  mocksAllowed: boolean;
}): LongTask | null {
  if (finishedLessonSets < 1) {
    return null;
  }

  if (isMockDue({ cadence: mockCadence, daysToExam, finishedLessonSets, mocks })) {
    return mocksAllowed ? "mock" : "test";
  }

  return essayCadence &&
    isEssayDue({ cadence: essayCadence, daysToExam, essays, finishedLessonSets })
    ? "essay"
    : null;
}
