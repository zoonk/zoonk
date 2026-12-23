import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { prisma, sql } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type IdentityKindSearch, type ProblemIdentityRequest } from "../_utils/identity-requests";
import { type IndexedDocument, type TextSearch, findRankedIds } from "../_utils/text-search-sql";

export function getProblemIdentityKey(title: string): string {
  return normalizeString(title);
}

/** No text index: one company's problems in one language are few, and its unique key finds them. */
function toProblemDocument({
  language,
  organizationId,
}: Pick<ProblemIdentityRequest, "language" | "organizationId">) {
  return {
    alias: sql`bp`,
    indexed: sql`bp.organization_id = ${organizationId}::uuid AND bp.language = ${language}`,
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
  const problem = await prisma.brandProblem.findUnique({
    select: { id: true },
    where: {
      organizationLanguageIdentity: {
        identityKey: getProblemIdentityKey(title),
        language,
        organizationId,
      },
    },
  });

  return problem?.id ?? null;
}

function findProblemCandidateIds({
  request,
  search,
}: {
  request: ProblemIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  return findRankedIds({ document: toProblemDocument(request), filters: sql`TRUE`, search });
}

export async function loadProblemCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const problems = await prisma.brandProblem.findMany({
    select: { id: true, summary: true, title: true },
    where: { id: { in: [...ids] } },
  });

  return problems.map(({ id, summary, title }) => ({ id, item: { description: summary, title } }));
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
