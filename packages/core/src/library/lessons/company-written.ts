import "server-only";
import { type Sql, sql } from "@zoonk/db";
import { COMPANY_WRITER, STAFF_WRITER } from "../courses/whole-course";
import { CURRENT_STEPS } from "./lesson-versions";

const PEOPLE = [COMPANY_WRITER, STAFF_WRITER];

/**
 * A lesson whose every screen a company sent, or a person fixed since. No model of ours writes
 * anything around it unasked: its company was told it pays nothing for the writing.
 */
export const WRITTEN_BY_COMPANY = {
  contentStatus: "completed" as const,
  organizationId: { not: null },
  steps: {
    none: { ...CURRENT_STEPS, model: { notIn: PEOPLE } },
    some: { ...CURRENT_STEPS, model: COMPANY_WRITER },
  },
};

/** Whether every written lesson of a chapter is one of those. */
export function chapterWrittenByCompany(chapterId: Sql): Sql {
  return sql`(
    EXISTS (
      SELECT 1 FROM library_chapters written WHERE written.id = ${chapterId}
        AND written.organization_id IS NOT NULL
    ) AND NOT EXISTS (
      SELECT 1 FROM chapter_lessons place
      JOIN library_steps screen ON screen.lesson_id = place.lesson_id
      WHERE place.chapter_id = ${chapterId} AND screen.retired_at IS NULL AND NOT screen.staged
        AND screen.model <> ALL(${PEOPLE}::text[])
    )
  )`;
}
