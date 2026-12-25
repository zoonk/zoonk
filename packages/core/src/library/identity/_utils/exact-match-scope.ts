import { type LibraryVisibility, type Sql, sql } from "@zoonk/db";
import { type ContentOwner, LIBRARY_OWNER } from "../../_utils/content-organization";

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
  row: Sql;
}): Sql {
  return contentOwner.teamOnly
    ? sql`(${row}.visibility = 'public' OR ${row}.owner_id IS NULL)`
    : sql`${row}.visibility = 'public'`;
}

const examPrep = (courseId: Sql) =>
  sql`EXISTS (SELECT 1 FROM courses WHERE id = ${courseId} AND format IN ('core', 'exam'))`;

/**
 * People learning a language and people preparing an exam on it never share chapters or lessons:
 * the exam's drills would reach someone learning to speak, and an exam's outline would write into
 * the language's own chapters.
 */
export function toSameLanguageUseSql({
  courseId,
  homeCourseId,
  targetLanguage,
}: {
  courseId: string | null;
  homeCourseId: Sql;
  targetLanguage: string | null;
}): Sql {
  return targetLanguage
    ? sql`${examPrep(sql`${courseId}::uuid`)} = ${examPrep(homeCourseId)}`
    : sql`TRUE`;
}
