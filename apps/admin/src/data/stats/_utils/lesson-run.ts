import { sql } from "@zoonk/db";

/** Completing a replay changes its kind to review. The library marker distinguishes it from practice. */
export const lessonRunWhere = { OR: [{ kind: "lesson" as const }, { lessonKind: "library" }] };
export const lessonRunSql = sql`(learning_events.kind = 'lesson' OR learning_events.lesson_kind = 'library')`;

/** Finished lessons with recorded time; zero-second sittings don't contribute to averages. */
export const timedLessonWhere = {
  endedAt: { not: null },
  ...lessonRunWhere,
  seconds: { gt: 0 },
} as const;

export const timedLessonSql = sql`(
  ${lessonRunSql}
  AND learning_events.ended_at IS NOT NULL
  AND learning_events.seconds > 0
)`;
