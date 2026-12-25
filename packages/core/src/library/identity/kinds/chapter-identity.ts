import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { db, sql } from "@zoonk/db";
import { buildChapterIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { ACADEMY_CHAPTER_PREFIX } from "../../../brands/problems/answer-chapter";
import { CHAPTER_IN_USE_SQL } from "../../_utils/content-organization";
import { INSTRUMENT_IDENTITY_PREFIX } from "../../instruments/contract";
import { listChapterCourses } from "../_utils/candidate-courses";
import {
  isInRequestScope,
  toSameLanguageUseSql,
  toSharedRowsSql,
} from "../_utils/exact-match-scope";
import { type ChapterIdentityRequest, type IdentityKindSearch } from "../_utils/identity-requests";
import { CHAPTER_DOCUMENT } from "../_utils/search-documents";
import { type TextSearch, findRankedIds } from "../_utils/text-search-sql";

async function findExactChapter({
  identityKey,
  request,
}: {
  identityKey: string;
  request: ChapterIdentityRequest;
}): Promise<string | null> {
  const chapter = await db.query.chapters.findFirst({
    columns: { id: true, organizationId: true, ownerId: true, visibility: true },
    where: {
      identityKey,
      language: request.language,
      ...(request.audience
        ? { homeCourse: { audience: request.audience } }
        : { OR: [{ homeCourse: false }, { homeCourse: { audience: { isNull: true } } }] }),
    },
  });

  return chapter &&
    isInRequestScope({
      contentOwner: request.course.contentOwner,
      ownerId: request.ownerId,
      row: chapter,
    })
    ? chapter.id
    : null;
}

/**
 * A pinned course teaches one older release of a product: its chapters are never reused, and it
 * reuses none, so a general chapter can't carry a lesson the main course rewrites into it.
 */
async function findChapterCandidateIds({
  request,
  search,
}: {
  request: ChapterIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const { contentOwner } = request.course;

  return findRankedIds({
    document: CHAPTER_DOCUMENT,
    filters: sql`c.language = ${request.language}
      AND (SELECT home.country FROM courses home WHERE home.id = c.home_course_id)
        IS NOT DISTINCT FROM (SELECT asking.country FROM courses asking WHERE asking.id = ${request.course.id}::uuid)
      AND (SELECT home.audience FROM courses home WHERE home.id = c.home_course_id)
        IS NOT DISTINCT FROM ${request.audience ?? null}::"ContentAudience"
      AND NOT EXISTS (
        SELECT 1 FROM courses home WHERE home.id = c.home_course_id AND home.stage IS NOT NULL
      )
      AND c.level = ${request.level}::"CourseLevel"
      AND ${toSharedRowsSql({ contentOwner, row: sql`c` })}
      AND c.organization_id IS NOT DISTINCT FROM ${contentOwner.organizationId}::uuid
      AND ${CHAPTER_IN_USE_SQL}
      AND NOT starts_with(c.identity_key, ${INSTRUMENT_IDENTITY_PREFIX})
      AND NOT starts_with(c.identity_key, ${ACADEMY_CHAPTER_PREFIX})
      AND c.target_language IS NOT DISTINCT FROM ${request.targetLanguage}
      AND ${toSameLanguageUseSql({
        courseId: request.course.id,
        homeCourseId: sql`c.home_course_id`,
        targetLanguage: request.targetLanguage,
      })}
      AND NOT EXISTS (
        SELECT 1 FROM course_chapters cc
        WHERE cc.chapter_id = c.id AND cc.course_id = ${request.course.id}::uuid
      )
      AND NOT EXISTS (
        SELECT 1 FROM courses home WHERE home.id = c.home_course_id AND home.is_pinned
      )
      AND NOT EXISTS (
        SELECT 1 FROM courses asking WHERE asking.id = ${request.course.id}::uuid AND asking.is_pinned
      )`,
    search,
  });
}

export async function loadChapterCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const chapters = await db.query.chapters.findMany({
    where: { id: { in: [...ids] } },
    with: {
      courses: {
        columns: {},
        orderBy: { createdAt: "asc" },
        with: { course: { columns: { title: true } } },
      },
      homeCourse: { columns: { title: true } },
    },
  });

  return chapters.map((chapter) => ({
    id: chapter.id,
    item: {
      courses: listChapterCourses(chapter),
      description: chapter.description,
      level: chapter.level,
      objectives: chapter.objectives,
      targetLanguage: chapter.targetLanguage,
      title: chapter.title,
    },
  }));
}

export function getChapterIdentitySearch(request: ChapterIdentityRequest): IdentityKindSearch {
  const identityKey = scopeIdentityKey({
    key: buildChapterIdentityKey({ ...request, courseId: request.course.id }),
    ownerId: request.ownerId,
  });

  return {
    aiSubject: {
      goal: request.goal,
      item: {
        courses: [request.course.title],
        description: request.description,
        level: request.level,
        objectives: request.objectives,
        targetLanguage: request.targetLanguage,
        title: request.title,
      },
      kind: "chapter",
      language: request.language,
    },
    baseTerms: [request.title],
    findCandidateIds: (search) => findChapterCandidateIds({ request, search }),
    findExact: () => findExactChapter({ identityKey, request }),
    identityKey,
  };
}
