import { type LibraryVisibility, type Sql, sql } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";

/**
 * Whose content it is: a company's or, with no organization, Zoonk's library. `teamOnly` content is
 * the company's private material, for its members only.
 */
export type ContentOwner = { organizationId: string | null; teamOnly: boolean };

export const LIBRARY_OWNER: ContentOwner = { organizationId: null, teamOnly: false };

export const COURSE_ORGANIZATION_SELECT = {
  organization: { select: { slug: true } },
  organizationId: true,
} as const;

export const CHAPTER_ORGANIZATION_SELECT = {
  homeCourse: { select: COURSE_ORGANIZATION_SELECT },
  organizationId: true,
} as const;

export const LESSON_ORGANIZATION_SELECT = {
  homeChapter: { select: CHAPTER_ORGANIZATION_SELECT },
  organizationId: true,
} as const;

type OwningCourse = { organization: { slug: string } | null; organizationId: string | null };

type OwnedRow = {
  homeChapter?: OwnedRow | null;
  homeCourse?: OwningCourse | null;
  organizationId: string | null;
};

/** The company a course's chapters, lessons and questions belong to; null for Zoonk's library. */
export function getCourseOrganizationId(course: OwningCourse): string | null {
  return course.organization?.slug === AI_ORG_SLUG ? null : course.organizationId;
}

/**
 * The company a chapter or lesson belongs to; null for Zoonk's library. The previous release writes
 * a company's rows without their organization while it still runs, so those are read from their home.
 */
export function getContentOrganizationId(row: OwnedRow): string | null {
  if (row.organizationId) {
    return row.organizationId;
  }

  if (row.homeCourse) {
    return getCourseOrganizationId(row.homeCourse);
  }

  return row.homeChapter ? getContentOrganizationId(row.homeChapter) : null;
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
export function getContentOwner(
  row: OwnedRow & { ownerId: string | null; visibility: LibraryVisibility },
): ContentOwner {
  const organizationId = getContentOrganizationId(row);

  return {
    organizationId,
    teamOnly: row.ownerId === null && isTeamOnly(organizationId, row.visibility),
  };
}

/** Rows of the organizations whose team the viewer is on. */
export function teamRowsVisibleTo(viewerId: string) {
  return { organization: { members: { some: { userId: viewerId } } } };
}

const COMPANY_COURSE = { organization: { slug: { not: AI_ORG_SLUG } } } as const;

/** `getContentOrganizationId` of a chapter `c`, compared for equality. */
export function toChapterOwnedBySql(organizationId: string | null): Sql {
  return sql`COALESCE(c.organization_id, (
    SELECT owner.id FROM courses home JOIN organizations owner ON owner.id = home.organization_id
    WHERE home.id = c.home_course_id AND owner.slug <> ${AI_ORG_SLUG}
  )) IS NOT DISTINCT FROM ${organizationId}::uuid`;
}

/** `getContentOrganizationId` of a lesson `l`, compared for equality. */
export function toLessonOwnedBySql(organizationId: string | null): Sql {
  return sql`COALESCE(l.organization_id, (
    SELECT owner.id FROM library_chapters c JOIN courses home ON home.id = c.home_course_id
      JOIN organizations owner ON owner.id = home.organization_id
    WHERE c.id = l.home_chapter_id AND owner.slug <> ${AI_ORG_SLUG}
  )) IS NOT DISTINCT FROM ${organizationId}::uuid`;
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

/** `getContentOrganizationId` of a chapter, compared for equality. */
export function chaptersOwnedBy(organizationId: string | null) {
  return organizationId
    ? { OR: [{ organizationId }, { homeCourse: { organizationId }, organizationId: null }] }
    : { NOT: { homeCourse: COMPANY_COURSE }, organizationId: null };
}

/** `getContentOrganizationId` of a lesson, compared for equality. */
export function lessonsOwnedBy(organizationId: string | null) {
  return organizationId
    ? {
        OR: [
          { organizationId },
          { homeChapter: { homeCourse: { organizationId } }, organizationId: null },
        ],
      }
    : { NOT: { homeChapter: { homeCourse: COMPANY_COURSE } }, organizationId: null };
}

/** A company's or the library's lessons that aren't one learner's own or written for a stage. */
export function sharedLessonsOf({ organizationId, teamOnly }: ContentOwner) {
  return {
    AND: [
      lessonsOwnedBy(organizationId),
      teamOnly
        ? { OR: [{ visibility: "public" as const }, { ownerId: null }] }
        : { visibility: "public" as const },
      { stage: null },
    ],
  };
}

const COMPANY_LESSON = {
  OR: [{ organizationId: { not: null } }, { homeChapter: { homeCourse: COMPANY_COURSE } }],
};

/** The same for a question, whose home is the lesson that asks it. */
export function itemsOwnedBy(organizationId: string | null) {
  return organizationId
    ? {
        OR: [
          { organizationId },
          { organizationId: null, steps: { some: { lesson: lessonsOwnedBy(organizationId) } } },
        ],
      }
    : { NOT: { steps: { some: { lesson: COMPANY_LESSON } } }, organizationId: null };
}
