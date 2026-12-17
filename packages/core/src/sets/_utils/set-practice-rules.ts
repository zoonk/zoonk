import { type PracticeAmount } from "../../plans/path/plan-state";
import { QUESTION_CAP } from "../../sessions/question-cap";

/** A set's practice asks about this many questions on what the set taught. */
const SET_PRACTICE_QUESTIONS = 6;

/** With more practice, a set's practice asks as many as a practice holds. */
export function getSetPracticeQuestions(practice: PracticeAmount): number {
  return practice === "more" ? QUESTION_CAP : SET_PRACTICE_QUESTIONS;
}
