import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type Course, type SQL, type TransactionClient, db, sameAs, sql } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { contentIdentityKey, getContentCountryScope } from "../../content-country";
import { type CourseIdentityRequest, type IdentityKindSearch } from "../_utils/identity-requests";
import { COURSE_DOCUMENT } from "../_utils/search-documents";
import {
  MAX_IDENTITY_CANDIDATES,
  type TextSearch,
  findRankedIds,
  toIndexedMatchesSql,
  toSearchQuery,
  toSearchVector,
} from "../_utils/text-search-sql";
import { toTitleTsQuery } from "../text-search-query";

type CourseTitleRequest = Pick<
  CourseIdentityRequest,
  "audience" | "country" | "format" | "language" | "ownerId" | "targetLanguage" | "title"
> & { readerStage?: Course["stage"] };

/**
 * A language's own course never holds an exam's prep for it, so neither is found for the other. An
 * exam's page has no chapters and is found by its exam, never by a title.
 */
export async function findCourseByTitle(
  request: CourseTitleRequest,
  client: TransactionClient = db,
): Promise<Course | null> {
  return client.query.courses
    .findFirst({
      orderBy: { createdAt: "asc" },
      where: {
        ...(request.ownerId
          ? { userId: request.ownerId, visibility: "private" }
          : { organization: { slug: AI_ORG_SLUG }, visibility: "public" }),
        audience: sameAs(request.audience ?? null),
        country: sameAs(getContentCountryScope(request)),
        format: request.format === "language" ? "language" : { notIn: ["exam", "language"] },
        instrument: { isNull: true },
        language: request.language,
        ...(request.readerStage && request.format === "language"
          ? {}
          : { normalizedTitle: normalizeString(request.title) }),
        stage: sameAs(request.readerStage ?? null),
        targetLanguage: sameAs(request.targetLanguage),
      },
    })
    .then((row) => row ?? null);
}

async function findExactCourse(request: CourseIdentityRequest): Promise<string | null> {
  const course = await findCourseByTitle(request);
  return course?.id ?? null;
}

/**
 * Text search ranks a wordy description above a bare title, so "Java" could miss "Java programming".
 * It also drops the "C" of "C++" in French and reads "Javaプログラミング" as one word, so a title that
 * holds the other comes first whatever its words.
 */
async function findClosestTitleIds({
  filters,
  language,
  title,
}: {
  filters: SQL;
  language: string;
  title: string;
}): Promise<string[]> {
  const name = normalizeString(title);
  const holds = sql`(strpos(${name}, c.normalized_title) > 0 OR strpos(c.normalized_title, ${name}) > 0)`;
  const words = toSearchQuery({ language, query: toTitleTsQuery(title) });
  const titleWords = toSearchVector({ language: sql`${language}`, parts: sql`ARRAY[c.title]` });

  const sharing = toIndexedMatchesSql({ document: COURSE_DOCUMENT, query: words });

  // 2 divides the rank by the title's length, so "Java programming" comes before a longer title.
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT c.id FROM courses c
    WHERE c.id IN (
      SELECT c.id FROM courses c WHERE ${filters} AND ${holds}
      UNION
      SELECT c.id FROM ${sharing} WHERE ${filters} AND ${titleWords} @@ ${words}
    )
    ORDER BY ${holds} DESC, ts_rank(${titleWords}, ${words}, 2) DESC, c.created_at
    LIMIT ${MAX_IDENTITY_CANDIDATES}`);

  return rows.map((row) => row.id);
}

async function findCourseCandidateIds({
  request,
  search,
}: {
  request: CourseIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const organization = await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } });

  if (!organization) {
    return [];
  }

  const filters = sql`c.organization_id = ${organization.id}::uuid
      AND c.audience IS NOT DISTINCT FROM ${request.audience ?? null}::"ContentAudience"
      AND c.country IS NOT DISTINCT FROM ${getContentCountryScope(request)}
      AND c.language = ${request.language}
      AND c.visibility = 'public'
      AND c.instrument IS NULL
      AND c.stage IS NULL
      AND c.format <> 'exam'
      AND (c.format = 'language') = ${request.format === "language"}
      AND c.target_language IS NOT DISTINCT FROM ${request.targetLanguage}`;

  const [byTitle, byText] = await Promise.all([
    findClosestTitleIds({ filters, language: request.language, title: request.title }),
    findRankedIds({ document: COURSE_DOCUMENT, filters, search }),
  ]);

  return [...new Set([...byTitle, ...byText])];
}

export async function loadCourseCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const courses = await db.query.courses.findMany({ where: { id: { in: [...ids] } } });

  return courses.map((course) => ({
    id: course.id,
    item: {
      description: course.description,
      targetLanguage: course.targetLanguage,
      title: course.title,
    },
  }));
}

export function getCourseIdentitySearch(request: CourseIdentityRequest): IdentityKindSearch {
  const identityKey = scopeIdentityKey({
    key: contentIdentityKey({
      audience: request.audience,
      country: getContentCountryScope(request),
      key: normalizeString(request.title),
    }),
    ownerId: request.ownerId,
  });

  return {
    aiSubject: {
      goal: request.goal,
      item: { targetLanguage: request.targetLanguage, title: request.title },
      kind: "course",
      language: request.language,
    },
    baseTerms: [request.title],
    findCandidateIds: (search) => findCourseCandidateIds({ request, search }),
    findExact: () => findExactCourse(request),
    identityKey,
  };
}
