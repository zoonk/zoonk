import "server-only";
import { type Filter, type Sql, type TransactionClient, and, prisma, sql } from "@zoonk/db";
import { COMPANY_WRITER, STAFF_WRITER } from "../courses/whole-course";
import { isCurrentStep } from "./lesson-versions";

const PEOPLE = [COMPANY_WRITER, STAFF_WRITER];

/**
 * A lesson whose every screen a company sent, or a person fixed since. No model of ours writes
 * anything around it unasked: its company was told it pays nothing for the writing.
 */
export const isWrittenByCompany: Filter<"Lesson"> = (lesson) =>
  and(
    lesson.contentStatus.eq("completed"),
    lesson.organizationId.isNotNull(),
    lesson.steps.none((step, tools) => and(isCurrentStep(step, tools), step.model.notIn(PEOPLE))),
    lesson.steps.some((step, tools) =>
      and(isCurrentStep(step, tools), step.model.eq(COMPANY_WRITER)),
    ),
  );

/** The skills our models may write more for: a company's own lessons are practiced with its questions. */
export async function leaveOutCompanyWritten(
  skillIds: readonly string[],
  client: TransactionClient = prisma,
): Promise<string[]> {
  if (skillIds.length === 0) {
    return [];
  }

  const taught = await client.orm.public.LessonSkill.where((tag) =>
    and(tag.lesson.some(isWrittenByCompany), tag.skillId.in([...skillIds])),
  )
    .distinct("skillId")
    .select("skillId")
    .all();

  const theirs = new Set(taught.map(({ skillId }) => skillId));
  return skillIds.filter((skillId) => !theirs.has(skillId));
}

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
