import "server-only";
import {
  type Filter,
  type SQL,
  type TransactionClient,
  db,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { COMPANY_WRITER, STAFF_WRITER } from "../courses/whole-course";
import { CURRENT_STEPS } from "./lesson-versions";

const PEOPLE = [COMPANY_WRITER, STAFF_WRITER];

/**
 * A lesson whose every screen a company sent, or a person fixed since. No model of ours writes
 * anything around it unasked: its company was told it pays nothing for the writing.
 */
export const WRITTEN_BY_COMPANY = {
  NOT: { steps: { ...CURRENT_STEPS, model: { notIn: PEOPLE } } },
  contentStatus: "completed",
  organizationId: { isNotNull: true },
  steps: { ...CURRENT_STEPS, model: COMPANY_WRITER },
} satisfies Filter<"lessons">;

/** The skills our models may write more for: a company's own lessons are practiced with its questions. */
export async function leaveOutCompanyWritten(
  skillIds: readonly string[],
  client: TransactionClient = db,
): Promise<string[]> {
  if (skillIds.length === 0) {
    return [];
  }

  const taught = await client
    .selectDistinct({ skillId: tables.lessonSkills.skillId })
    .from(tables.lessonSkills)
    .where(matching.lessonSkills({ lesson: WRITTEN_BY_COMPANY, skillId: { in: [...skillIds] } }));

  const theirs = new Set(taught.map(({ skillId }) => skillId));
  return skillIds.filter((skillId) => !theirs.has(skillId));
}

/** Whether every written lesson of a chapter is one of those. */
export function chapterWrittenByCompany(chapterId: SQL): SQL {
  return sql`(
    EXISTS (
      SELECT 1 FROM library_chapters written WHERE written.id = ${chapterId}
        AND written.organization_id IS NOT NULL
    ) AND NOT EXISTS (
      SELECT 1 FROM chapter_lessons place
      JOIN library_steps screen ON screen.lesson_id = place.lesson_id
      WHERE place.chapter_id = ${chapterId} AND screen.retired_at IS NULL AND NOT screen.staged
        AND screen.model <> ALL(${sql.param(PEOPLE)}::text[])
    )
  )`;
}
