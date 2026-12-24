import { type Filter, and, or, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { NOT_MISTAKE_PRACTICE } from "../../../mistakes/practice-answer";

const isStandaloneAnswer: Filter<"Attempt"> = (attempt) =>
  and(attempt.fromLesson.eq(false), attempt.itemId.isNotNull(), attempt.studySessionId.isNull());

export const COVERAGE_ANSWER_FILTER: Filter<"Attempt"> = (attempt, tools) =>
  and(
    NOT_MISTAKE_PRACTICE(attempt, tools),
    or(attempt.isPlacement.eq(true), isStandaloneAnswer(attempt, tools)),
    attempt.mockExamId.isNull(),
  );

export const SITTING_ANSWER_FILTER: Filter<"Attempt"> = (attempt, tools) =>
  and(
    isStandaloneAnswer(attempt, tools),
    attempt.isPlacement.eq(true),
    attempt.mockExamId.isNull(),
  );

const STANDALONE_ANSWER_SQL = sql`item_id IS NOT NULL AND NOT from_lesson AND study_session_id IS NULL`;

export const COVERAGE_ANSWER_SQL = sql`mock_exam_id IS NULL AND NOT (answer ? 'practiceMistakeId') AND (is_placement OR (${STANDALONE_ANSWER_SQL}))`;
export const SITTING_ANSWER_SQL = sql`mock_exam_id IS NULL AND is_placement AND ${STANDALONE_ANSWER_SQL}`;

export type PlacementAnswerRow = {
  answer: unknown;
  answeredAt: Date;
  fromLesson: boolean;
  isPlacement: boolean;
  itemId: string | null;
  mockExamId: string | null;
  studySessionId: string | null;
};

export function isPlacementAnswer(attempt: PlacementAnswerRow): boolean {
  return (
    attempt.mockExamId === null &&
    !(isJsonObject(attempt.answer) && "practiceMistakeId" in attempt.answer) &&
    (attempt.isPlacement ||
      (attempt.itemId !== null && !attempt.fromLesson && attempt.studySessionId === null))
  );
}

/** Counts only answers since this goal or its test began; older ones still contribute placement evidence. */
export function countPlacementAnswers({
  attempts,
  since,
}: {
  attempts: PlacementAnswerRow[];
  since: Date | null;
}): number {
  return since === null
    ? 0
    : attempts.filter((attempt) => isPlacementAnswer(attempt) && attempt.answeredAt >= since)
        .length;
}
