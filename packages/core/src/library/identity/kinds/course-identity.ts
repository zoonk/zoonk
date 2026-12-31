import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type Course, type TransactionClient, db, sameAs, sql } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { contentIdentityKey, getContentCountryScope } from "../../content-country";
import { type CourseIdentityRequest, type IdentityKindSearch } from "../_utils/identity-requests";
import { COURSE_DOCUMENT } from "../_utils/search-documents";
import { type TextSearch, findRankedIds } from "../_utils/text-search-sql";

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

  return findRankedIds({
    document: COURSE_DOCUMENT,
    filters: sql`c.organization_id = ${organization.id}::uuid
      AND c.audience IS NOT DISTINCT FROM ${request.audience ?? null}::"ContentAudience"
      AND c.country IS NOT DISTINCT FROM ${getContentCountryScope(request)}
      AND c.language = ${request.language}
      AND c.visibility = 'public'
      AND c.instrument IS NULL
      AND c.stage IS NULL
      AND c.format <> 'exam'
      AND (c.format = 'language') = ${request.format === "language"}
      AND c.target_language IS NOT DISTINCT FROM ${request.targetLanguage}`,
    search,
  });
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
