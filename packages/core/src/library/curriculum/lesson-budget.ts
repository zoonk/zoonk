import { daysBetween } from "../../plans/path/plan-date";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";

const SHORT_EXAM_MAX_DAYS = 7;

const MOST_CLASS_TEST_MINUTES = 120;

/** The last day before the test goes to review, so it holds no new lesson. */
const REVIEW_DAYS = 1;

const GAPS_DAYS_SHARE = 0.6;
const GAPS_LEARNING_SHARE = 0.5;
const PRACTICE_LEARNING_SHARE = 0.35;

/** How many lessons a handout's curriculum holds when its test is within a week; null otherwise. */
export function getLessonBudget({
  targetDate,
  today,
}: {
  targetDate: Date | null;
  today: Date;
}): number | null {
  const studyDays = targetDate ? daysBetween(today, targetDate) : 0;

  if (studyDays <= 0 || studyDays > SHORT_EXAM_MAX_DAYS) {
    return null;
  }

  const before = studyDays - REVIEW_DAYS;
  const gapsDays = Math.max(1, Math.round(before * GAPS_DAYS_SHARE));
  const practiceDays = Math.max(0, before - gapsDays);

  const minutes =
    (gapsDays * GAPS_LEARNING_SHARE + practiceDays * PRACTICE_LEARNING_SHARE) *
    MOST_CLASS_TEST_MINUTES;

  return Math.max(1, Math.floor(minutes / DEFAULT_LESSON_MINUTES));
}
