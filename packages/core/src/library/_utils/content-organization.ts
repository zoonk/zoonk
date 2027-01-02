import { type Filter, type LibraryVisibility, type Organization, sameAs, sql } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isFileLessonIdentityKey } from "../lessons/file-lesson-identity";

/**
 * Whose content it is: a company's or, with no organization, Zoonk's library. `teamOnly` content is
 * the company's private material, for its members only.
 */
export type ContentOwner = { organizationId: string | null; teamOnly: boolean };

export const LIBRARY_OWNER: ContentOwner = { organizationId: null, teamOnly: false };

export const COURSE_ORGANIZATION_SELECT = {
  columns: { organizationId: true },
  with: { organization: { columns: { slug: true } } },
} as const;

type OwningCourse = { organization: { slug: string } | null; organizationId: string | null };

/** The company a course's chapters, lessons and questions belong to; null for Zoonk's library. */
export function getCourseOrganizationId(course: OwningCourse): string | null {
  return course.organization?.slug === AI_ORG_SLUG ? null : course.organizationId;
}

function isTeamOnly(organizationId: string | null, visibility: LibraryVisibility): boolean {
  return organizationId !== null && visibility === "private";
}

export function getCourseContentOwner(
  course: OwningCourse & { visibility: LibraryVisibility },
): ContentOwner {
  const organizationId = getCourseOrganizationId(course);
  return { organizationId, teamOnly: isTeamOnly(organizationId, course.visibility) };
}

/** For a chapter or a lesson. */
export function getContentOwner({
  organizationId,
  ownerId,
  visibility,
}: {
  organizationId: string | null;
  ownerId: string | null;
  visibility: LibraryVisibility;
}): ContentOwner {
  return { organizationId, teamOnly: ownerId === null && isTeamOnly(organizationId, visibility) };
}

/**
 * A lesson for a company's page or its team there, which its people change line by line. Never one of a Teams
 * company, or of a school, whose own come from a teacher's file.
 */
export function isBrandLesson({
  chapter,
  lesson,
}: {
  chapter:
    | { homeCourse: { organization: Pick<Organization, "kind"> | null } | null }
    | null
    | undefined;
  lesson: Parameters<typeof getContentOwner>[0] & { identityKey: string };
}): boolean {
  return (
    getContentOwner(lesson).organizationId !== null &&
    !isFileLessonIdentityKey(lesson.identityKey) &&
    chapter?.homeCourse?.organization?.kind !== "teams"
  );
}

/** Rows of the organizations whose team the viewer is on. */
export function teamRowsVisibleTo(viewerId: string) {
  return { organization: { members: { userId: viewerId } } } satisfies Filter<"chapters">;
}

/** A company's chapter `c` it hasn't archived, alone or with its course, so new content may use it. */
export const CHAPTER_IN_USE_SQL = sql`(c.organization_id IS NULL OR EXISTS (
    SELECT 1 FROM course_chapters placed JOIN courses course ON course.id = placed.course_id
    WHERE placed.chapter_id = c.id AND course.archived_at IS NULL
  ))`;

/** The same for a lesson `l`. */
export const LESSON_IN_USE_SQL = sql`(l.organization_id IS NULL OR EXISTS (
    SELECT 1 FROM chapter_lessons placed
    JOIN course_chapters shelf ON shelf.chapter_id = placed.chapter_id
    JOIN courses course ON course.id = shelf.course_id
    WHERE placed.lesson_id = l.id AND course.archived_at IS NULL
  ))`;

/** A company's or the library's lessons that aren't one learner's own or written for a stage. */
export function sharedLessonsOf({ organizationId, teamOnly }: ContentOwner) {
  return {
    organizationId: sameAs(organizationId),
    stage: { isNull: true },
    ...(teamOnly
      ? { OR: [{ visibility: "public" }, { ownerId: { isNull: true } }] }
      : { visibility: "public" }),
  } satisfies Filter<"lessons">;
}
