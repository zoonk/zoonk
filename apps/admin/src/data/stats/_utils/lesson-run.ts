import { type Filter, and, or, sql } from "@zoonk/db";

/** Completing a replay changes its kind to review. The library marker distinguishes it from practice. */
export const lessonRunWhere: Filter<"LearningEvent"> = (event) =>
  or(event.kind.eq("lesson"), event.lessonKind.eq("library"));

export const lessonRunSql = sql`(learning_events.kind = 'lesson' OR learning_events.lesson_kind = 'library')`;

/** Finished lessons with recorded time; zero-second sittings don't contribute to averages. */
export const timedLessonWhere: Filter<"LearningEvent"> = (event, tools) =>
  and(event.endedAt.isNotNull(), lessonRunWhere(event, tools), event.seconds.gt(0));

export const timedLessonSql = sql`(
  ${lessonRunSql}
  AND learning_events.ended_at IS NOT NULL
  AND learning_events.seconds > 0
)`;
