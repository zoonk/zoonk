import { type LibraryVisibility, type SQL, sql } from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER } from "../../_utils/content-organization";
import { OLD_CHAPTER_SQL } from "../../language/old-chapter-sql";

export function isInRequestScope({
  contentOwner = LIBRARY_OWNER,
  ownerId,
  row,
}: {
  contentOwner?: ContentOwner;
  ownerId: string | null | undefined;
  row: { organizationId: string | null; ownerId: string | null; visibility: LibraryVisibility };
}): boolean {
  if (row.organizationId !== contentOwner.organizationId) {
    return false;
  }

  if (ownerId) {
    return row.visibility === "private" && row.ownerId === ownerId;
  }

  return row.visibility === "public" || (contentOwner.teamOnly && row.ownerId === null);
}

/** `isInRequestScope`'s visibility for a search, which only shared requests run. */
export function toSharedRowsSql({
  contentOwner,
  row,
}: {
  contentOwner: ContentOwner;
  row: SQL;
}): SQL {
  return contentOwner.teamOnly
    ? sql`(${row}.visibility = 'public' OR ${row}.owner_id IS NULL)`
    : sql`${row}.visibility = 'public'`;
}

const examPrep = (courseId: SQL) =>
  sql`EXISTS (SELECT 1 FROM courses WHERE id = ${courseId} AND format IN ('core', 'exam'))`;

/**
 * People learning a language and people preparing an exam on it never share chapters or lessons:
 * the exam's drills would reach someone learning to speak, and an exam's outline would write into
 * the language's own chapters. A language's own course borrows nothing outlined before its chapters
 * were scenes either, or what a course laid out again replaced would come back with its next goal.
 */
export function toSameLanguageUseSql({
  chapterId,
  courseId,
  targetLanguage,
}: {
  /** The candidate's home chapter, or the candidate itself. */
  chapterId: SQL;
  courseId: string | null;
  targetLanguage: string | null;
}): SQL {
  if (!targetLanguage) {
    return sql`TRUE`;
  }

  const forExam = examPrep(sql`${courseId}::uuid`);
  const homeCourse = sql`(SELECT home_course_id FROM library_chapters WHERE id = ${chapterId})`;

  return sql`${forExam} = ${examPrep(homeCourse)} AND (${forExam} OR NOT EXISTS (
    SELECT 1 FROM library_chapters ch WHERE ch.id = ${chapterId} AND ${OLD_CHAPTER_SQL}
  ))`;
}
