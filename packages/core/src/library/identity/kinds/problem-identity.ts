import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { db, sql } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { LISTED_COURSE } from "../../../brands/academy/listed-course";
import { FOR_OUR_MODELS } from "../../../brands/problems/_utils/for-our-models";
import { type IdentityKindSearch, type ProblemIdentityRequest } from "../_utils/identity-requests";
import { COURSE_DOCUMENT } from "../_utils/search-documents";
import { type IndexedDocument, type TextSearch, findRankedIds } from "../_utils/text-search-sql";

export function getProblemIdentityKey(title: string): string {
  return normalizeString(title);
}

/**
 * No text index: one company's problems in one language are few, and its unique key finds them.
 * `NOT bp.from_visitor` is `FOR_OUR_MODELS`.
 */
function toProblemDocument({
  language,
  organizationId,
}: Pick<ProblemIdentityRequest, "language" | "organizationId">) {
  return {
    alias: sql`bp`,
    indexed: sql`bp.organization_id = ${organizationId}::uuid AND bp.language = ${language} AND NOT bp.from_visitor`,
    language: sql`bp.language`,
    parts: sql`ARRAY[bp.title, bp.identity_key, bp.summary]`,
    table: sql`brand_problems`,
  } satisfies IndexedDocument;
}

async function findExactProblem({
  language,
  organizationId,
  title,
}: ProblemIdentityRequest): Promise<string | null> {
  const problem = await db.query.brandProblems.findFirst({
    columns: { id: true },
    where: {
      ...FOR_OUR_MODELS,
      identityKey: getProblemIdentityKey(title),
      language,
      organizationId,
    },
  });

  return problem?.id ?? null;
}

/** A course on the company's page can solve what someone typed, before anyone brought it. */
async function findCourseIds({
  request: { language, organizationId },
  search,
}: {
  request: ProblemIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const listed = await db.query.academyCourses.findMany({
    columns: { courseId: true },
    where: { AND: [LISTED_COURSE, { course: { organizationId }, language }] },
  });

  return listed.length === 0
    ? []
    : findRankedIds({
        document: COURSE_DOCUMENT,
        filters: sql`c.id = ANY(${sql.param(listed.map(({ courseId }) => courseId))}::uuid[])`,
        search,
      });
}

async function findProblemCandidateIds({
  request,
  search,
}: {
  request: ProblemIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const [problems, courses] = await Promise.all([
    findRankedIds({ document: toProblemDocument(request), filters: sql`TRUE`, search }),
    findCourseIds({ request, search }),
  ]);

  return [...problems, ...courses];
}

export async function loadProblemCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const [problems, courses] = await Promise.all([
    db.query.brandProblems.findMany({
      columns: { id: true, summary: true, title: true },
      where: { id: { in: [...ids] } },
    }),
    db.query.courses.findMany({
      columns: { id: true, title: true },
      where: { academyCourse: true, id: { in: [...ids] } },
      with: { academyCourse: { columns: { line: true } } },
    }),
  ]);

  return [
    ...problems.map(({ id, summary, title }) => ({ id, item: { description: summary, title } })),
    ...courses.map(({ academyCourse, id, title }) => ({
      id,
      item: { description: academyCourse?.line ?? "", title },
    })),
  ];
}

export function getProblemIdentitySearch(request: ProblemIdentityRequest): IdentityKindSearch {
  return {
    aiSubject: {
      item: { description: request.summary, title: request.title },
      kind: "problem",
      language: request.language,
    },
    baseTerms: [request.title],
    findCandidateIds: (search) => findProblemCandidateIds({ request, search }),
    findExact: () => findExactProblem(request),
    identityKey: getProblemIdentityKey(request.title),
  };
}
