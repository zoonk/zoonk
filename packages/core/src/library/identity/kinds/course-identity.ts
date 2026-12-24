import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type Course, type TransactionClient, and, prisma, sql } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { contentIdentityKey, getContentCountryScope } from "../../content-country";
import { type CourseIdentityRequest, type IdentityKindSearch } from "../_utils/identity-requests";
import { COURSE_DOCUMENT } from "../_utils/search-documents";
import { type TextSearch, findRankedIds } from "../_utils/text-search-sql";

type CourseTitleRequest = Pick<
  CourseIdentityRequest,
  "audience" | "country" | "language" | "ownerId" | "targetLanguage" | "title"
>;

export async function findCourseByTitle(
  request: CourseTitleRequest,
  client: TransactionClient = prisma,
): Promise<Course | null> {
  return client.orm.public.Course.where({
    audience: request.audience ?? null,
    country: getContentCountryScope(request),
    instrument: null,
    language: request.language,
    normalizedTitle: normalizeString(request.title),
    targetLanguage: request.targetLanguage,
  })
    .where((course) =>
      request.ownerId
        ? and(course.userId.eq(request.ownerId), course.visibility.eq("private"))
        : and(course.organization.some({ slug: AI_ORG_SLUG }), course.visibility.eq("public")),
    )
    .orderBy((row) => row.createdAt.asc())
    .first();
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
  const organization = await prisma.orm.public.Organization.where({ slug: AI_ORG_SLUG }).first();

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
      AND c.target_language IS NOT DISTINCT FROM ${request.targetLanguage}`,
    search,
  });
}

export async function loadCourseCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const courses = await prisma.orm.public.Course.where((row) => row.id.in([...ids])).all();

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
