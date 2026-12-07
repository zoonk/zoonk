import { EXAM_WEEK_DAYS } from "../../exams/exam-week";
import { type DifficultyBias, parsePlanSettings } from "../../plans/planner/plan-state";

/** In the last exam week, stop raising practice above the exam's difficulty. */
export function getPracticeDifficulty({
  daysToExam,
  hasLessonsLeft,
  settings,
}: {
  daysToExam: number | null;
  hasLessonsLeft: boolean;
  settings: unknown;
}): DifficultyBias {
  const { difficultyBias } = parsePlanSettings(settings);
  const isPracticeTime = !hasLessonsLeft && daysToExam !== null && daysToExam > EXAM_WEEK_DAYS;

  return isPracticeTime && difficultyBias !== "easier" ? "harder" : difficultyBias;
}
