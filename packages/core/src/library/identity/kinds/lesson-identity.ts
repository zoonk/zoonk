import "server-only";
import {
  type LibraryIdentityCandidate,
  type LibraryIdentitySubject,
} from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type Filter, type SQL, db, sameAs, sql } from "@zoonk/db";
import {
  buildLessonIdentityKey,
  scopeCompanyKey,
  scopeIdentityKey,
} from "@zoonk/utils/identity-key";
import {
  type ContentOwner,
  LESSON_IN_USE_SQL,
  LIBRARY_OWNER,
} from "../../_utils/content-organization";
import { getContentCountryScope } from "../../content-country";
import { INSTRUMENT_IDENTITY_PREFIX } from "../../instruments/contract";
import { QUICK_LESSON_KEY_SQL_PATTERN } from "../../quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_IDENTITY_PATTERN } from "../../second-takes/second-take-identity";
import { listChaptersCourses } from "../_utils/candidate-courses";
import {
  isInRequestScope,
  toSameLanguageUseSql,
  toSharedRowsSql,
} from "../_utils/exact-match-scope";
import { type IdentityKindSearch, type LessonIdentityRequest } from "../_utils/identity-requests";
import { LESSON_DOCUMENT, SKILL_DOCUMENT } from "../_utils/search-documents";
import {
  MAX_IDENTITY_CANDIDATES,
  MAX_MATCHES_PER_TERM,
  type TextSearch,
  toIndexedMatchesSql,
  toSearchVector,
  toTermMatchesSql,
  toTermQueries,
  toVectorSearchSql,
} from "../_utils/text-search-sql";
import { type SearchTerm, toWordTsQuery } from "../text-search-query";

function getRequestOwner({ contentOwner, course }: LessonIdentityRequest): ContentOwner {
  return course?.contentOwner ?? contentOwner ?? LIBRARY_OWNER;
}

async function findExactLesson({
  identityKey,
  request,
}: {
  identityKey: string;
  request: LessonIdentityRequest;
}): Promise<string | null> {
  const audience = request.audience ?? null;
  const taughtTo = sameAs(audience);
  const home = { homeChapter: { homeCourse: { audience: taughtTo } } } satisfies Filter<"lessons">;

  const lesson = await db.query.lessons.findFirst({
    columns: { id: true, organizationId: true, ownerId: true, visibility: true },
    where: {
      identityKey,
      language: request.language,
      stage: { isNull: true },
      ...(audience
        ? {
            OR: [
              home,
              {
                AND: [
                  { OR: [{ homeChapter: false }, { homeChapter: { homeCourse: false } }] },
                  { skills: { skill: { audience } } },
                ],
              },
            ],
          }
        : { OR: [home, { homeChapter: false }, { homeChapter: { homeCourse: false } }] }),
      NOT: { skills: { NOT: { skill: { audience: taughtTo } } } },
    },
  });

  return lesson &&
    isInRequestScope({
      contentOwner: getRequestOwner(request),
      ownerId: request.ownerId,
      row: lesson,
    })
    ? lesson.id
    : null;
}

const LESSON_WITH_SKILLS_DOCUMENT = {
  language: LESSON_DOCUMENT.language,
  parts: sql`${LESSON_DOCUMENT.parts} || (
    SELECT string_agg(s.name, ' ') FROM lesson_skills ls JOIN skills s ON s.id = ls.skill_id
    WHERE ls.lesson_id = l.id)`,
};

/**
 * A pinned course teaches one older release of a product: a lesson homed in it serves only that
 * course, and it reuses no lesson homed in another course of its product, which a release update
 * may rewrite for a later release.
 */
function toOutsidePinnedSql(courseId: string | null): SQL {
  return sql`NOT EXISTS (
    SELECT 1 FROM library_chapters hc JOIN courses home ON home.id = hc.home_course_id
    WHERE hc.id = l.home_chapter_id
      AND home.id IS DISTINCT FROM ${courseId}::uuid
      AND (home.is_pinned OR home.product_id IN (
        SELECT asking.product_id FROM courses asking
        WHERE asking.id = ${courseId}::uuid AND asking.is_pinned
      ))
  )`;
}

function toEligibleLessonSql(request: LessonIdentityRequest): SQL {
  const contentOwner = getRequestOwner(request);

  // A unit names its staged lessons itself, so a search only ever looks for one with no stage.
  return sql`l.language = ${request.language}
    AND l.stage IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM library_chapters ch JOIN courses home ON home.id = ch.home_course_id
      WHERE ch.id = l.home_chapter_id AND (home.country IS DISTINCT FROM ${getContentCountryScope(request)}
        OR home.audience IS DISTINCT FROM ${request.audience ?? null}::"ContentAudience")
    )
    AND (${request.audience ?? null}::"ContentAudience" IS NULL OR EXISTS (
      SELECT 1 FROM library_chapters ch JOIN courses home ON home.id = ch.home_course_id
      WHERE ch.id = l.home_chapter_id AND home.audience = ${request.audience ?? null}::"ContentAudience"
    ) OR EXISTS (
      SELECT 1 FROM lesson_skills ls JOIN skills skill ON skill.id = ls.skill_id
      WHERE ls.lesson_id = l.id AND skill.audience = ${request.audience ?? null}::"ContentAudience"
    ))
    AND NOT EXISTS (
      SELECT 1 FROM lesson_skills cs JOIN skills country_skill ON country_skill.id = cs.skill_id
      WHERE cs.lesson_id = l.id AND (country_skill.country IS DISTINCT FROM ${getContentCountryScope(request)}
        OR country_skill.audience IS DISTINCT FROM ${request.audience ?? null}::"ContentAudience")
    )
    AND l.level = ${request.level}::"CourseLevel"
    AND ${toSharedRowsSql({ contentOwner, row: sql`l` })}
    AND l.organization_id IS NOT DISTINCT FROM ${contentOwner.organizationId}::uuid
    AND ${LESSON_IN_USE_SQL}
    AND l.target_language IS NOT DISTINCT FROM ${request.targetLanguage}
    AND l.identity_key !~ ${QUICK_LESSON_KEY_SQL_PATTERN}
    AND l.identity_key !~ ${SECOND_TAKE_IDENTITY_PATTERN}
    AND NOT starts_with(l.identity_key, ${INSTRUMENT_IDENTITY_PREFIX})
    AND ${toSameLanguageUseSql({
      courseId: request.course?.id ?? null,
      homeCourseId: sql`(SELECT ch.home_course_id FROM library_chapters ch WHERE ch.id = l.home_chapter_id)`,
      targetLanguage: request.targetLanguage,
    })}
    AND ${toOutsidePinnedSql(request.course?.id ?? null)}`;
}

function toLessonsHoldingSql({ eligible, query }: { eligible: SQL; query: SQL }): SQL {
  return sql`SELECT l.id FROM ${toIndexedMatchesSql({ document: LESSON_DOCUMENT, query })}
    WHERE ${eligible}`;
}

function toLessonsTeachingSql({
  eligible,
  language,
  query,
}: {
  eligible: SQL;
  language: string;
  query: SQL;
}): SQL {
  // `OFFSET 0` keeps PostgreSQL from merging steps and rescanning eligibility indexes for each lesson.
  return sql`SELECT l.id FROM ${toIndexedMatchesSql({ document: SKILL_DOCUMENT, query })}
    CROSS JOIN LATERAL (
      SELECT ls.lesson_id FROM lesson_skills ls WHERE ls.skill_id = s.id OFFSET 0
    ) ls
    CROSS JOIN LATERAL (
      SELECT l.id FROM (
        SELECT * FROM library_lessons l WHERE l.id = ls.lesson_id OFFSET 0
      ) l WHERE ${eligible} OFFSET 0
    ) l
    WHERE s.language = ${language}`;
}

function toWordQueries(term: SearchTerm): string[] {
  return term.map((spellings) => toWordTsQuery(spellings));
}

function listSplitTermWords(terms: readonly SearchTerm[]): string[] {
  const searched = new Set(
    terms.filter((term) => term.length === 1).flatMap((term) => toWordQueries(term)),
  );

  const words = terms.filter((term) => term.length > 1).flatMap((term) => toWordQueries(term));

  return [...new Set(words)].filter((word) => !searched.has(word));
}

async function findRankedLessonIds({
  request,
  search,
}: {
  request: LessonIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const eligible = toEligibleLessonSql(request);
  const termQueries = toTermQueries(search);

  const holding = toTermMatchesSql({
    language: search.language,
    queries: termQueries,
    select: (query) => toLessonsHoldingSql({ eligible, query }),
  });

  const teaching = toTermMatchesSql({
    language: search.language,
    queries: termQueries,
    select: (query) => toLessonsTeachingSql({ eligible, language: request.language, query }),
  });

  const teachingWord = toTermMatchesSql({
    language: search.language,
    queries: listSplitTermWords(search.terms),
    select: (query) => toLessonsTeachingSql({ eligible, language: request.language, query }),
  });

  const { matches, rank } = toVectorSearchSql({ search, vector: sql`document` });

  // Materialized so each lesson's document is computed once, for both the match and the rank.
  const { rows } = await db.execute<{ id: string }>(sql`
    WITH pool AS (
      SELECT id FROM (${holding}) holding
      UNION
      SELECT id FROM (${teaching}) teaching
      UNION
      SELECT id FROM (${teachingWord}) teaching_word WHERE matches < ${MAX_MATCHES_PER_TERM}
    ),
    documents AS MATERIALIZED (
      SELECT l.id, ${toSearchVector(LESSON_WITH_SKILLS_DOCUMENT)} AS document
      FROM library_lessons l
      WHERE l.id IN (SELECT id FROM pool)
    )
    SELECT id FROM documents
    WHERE ${matches}
    ORDER BY ${rank} DESC, id
    LIMIT ${MAX_IDENTITY_CANDIDATES}`);

  return rows.map((row) => row.id);
}

export async function loadLessonCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const lessons = await db.query.lessons.findMany({
    columns: { spec: false, summary: false },
    where: { id: { in: [...ids] } },
    with: {
      chapters: {
        columns: {},
        orderBy: { createdAt: "asc" },
        with: {
          chapter: {
            columns: {},
            with: {
              courses: {
                columns: {},
                orderBy: { createdAt: "asc" },
                with: { course: { columns: { title: true } } },
              },
              homeCourse: { columns: { title: true } },
            },
          },
        },
      },
      skills: { with: { skill: { columns: { name: true } } } },
    },
  });

  return lessons.map((lesson) => ({
    id: lesson.id,
    item: {
      courses: listChaptersCourses(lesson),
      description: lesson.description,
      level: lesson.level,
      skills: lesson.skills.map((item) => item.skill.name),
      targetLanguage: lesson.targetLanguage,
      title: lesson.title,
    },
  }));
}

function toLessonIdentitySubject(request: LessonIdentityRequest): LibraryIdentitySubject {
  return {
    goal: request.goal,
    item: {
      courses: request.course ? [request.course.title] : [],
      description: request.description,
      level: request.level,
      skills: request.skills.map((skill) => skill.name),
      targetLanguage: request.targetLanguage,
      title: request.title,
    },
    kind: "lesson",
    language: request.language,
  };
}

export function getLessonIdentitySearch(request: LessonIdentityRequest): IdentityKindSearch {
  const skillNames = request.skills.map((skill) => skill.name);

  const identityKey = scopeIdentityKey({
    key: scopeCompanyKey({
      ...(request.course ? LIBRARY_OWNER : getRequestOwner(request)),
      key: buildLessonIdentityKey({
        courseId: request.course?.id ?? null,
        level: request.level,
        skillIds: request.skills.map((skill) => skill.id),
        targetLanguage: request.targetLanguage,
        title: request.sharesSkills ? request.title : null,
      }),
    }),
    ownerId: request.ownerId,
  });

  return {
    aiSubject: toLessonIdentitySubject(request),
    baseTerms: [request.title, ...skillNames],
    findCandidateIds: (search) => findRankedLessonIds({ request, search }),
    findExact: () => findExactLesson({ identityKey, request }),
    identityKey,
  };
}
