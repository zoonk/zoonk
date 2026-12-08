import "server-only";
import {
  type ExamDescription,
  decideExamIdentity,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type ExamBlueprint, prisma, sql } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { EXAM_BLUEPRINT_DOCUMENT } from "../identity/_utils/search-documents";
import { findRankedIds, orderByIds, toTextSearch } from "../identity/_utils/text-search-sql";
import { type ExamIdentity, buildExamIdentityKey, findExamBlueprintByKey } from "./exam-identity";

async function searchExamBlueprints({
  acrossLanguages,
  country,
  language,
  terms,
}: {
  acrossLanguages: boolean;
  country: string | null;
  language: string;
  terms: string[];
}): Promise<ExamBlueprint[]> {
  const search = toTextSearch({ language, terms });

  if (!search) {
    return [];
  }

  const inCountry = country === null ? sql`TRUE` : sql`e.country = ${country}`;

  const ids = await findRankedIds({
    document: EXAM_BLUEPRINT_DOCUMENT,
    filters: sql`${acrossLanguages ? sql`TRUE` : sql`e.language = ${language}`} AND ${inCountry} AND e.visibility = 'public'`,
    search,
  });

  const blueprints = await prisma.examBlueprint.findMany({ where: { id: { in: ids } } });

  return orderByIds(ids, blueprints);
}

export type ExamRequest = Omit<ExamIdentity, "country"> & { country: string | null };

export type SameExamSearch =
  | { blueprint: ExamBlueprint | null; status: "settled" }
  | { candidates: ExamBlueprint[]; request: ExamDescription; status: "undecided" };

/** Finds the stored exam a request names without a model call, or the candidates to decide on. */
export async function searchSameExam({
  acrossLanguages = false,
  request,
  searchTerms,
}: {
  acrossLanguages?: boolean;
  request: ExamRequest;
  searchTerms: string[];
}): Promise<SameExamSearch> {
  const identityKey = buildExamIdentityKey(request);

  const exact =
    request.country === null
      ? null
      : await findExamBlueprintByKey({ identityKey, language: request.language });

  if (exact || request.ownerId) {
    return { blueprint: exact, status: "settled" };
  }

  if (acrossLanguages && request.country) {
    const [match] = await prisma.$queryRaw<{ id: string }[]>`
      SELECT b.id FROM exam_blueprints b
      LEFT JOIN exam_blueprint_words w ON w.exam_blueprint_id=b.id AND w.language=${getBaseLanguage(request.language)}
      WHERE b.country=${request.country} AND b.visibility='public' AND b.owner_id IS NULL
        AND (b.identity_key=${identityKey} OR (
          lower(trim(coalesce(w.words ->> b.name, b.name)))=lower(trim(${request.name}::text))
          AND lower(trim(coalesce(w.words ->> b.role, b.role, '')))=lower(trim(${request.role ?? ""}::text))
        ))
      ORDER BY b.updated_at DESC, b.id LIMIT 1`;

    if (match) {
      const blueprint = await prisma.examBlueprint.findUnique({ where: { id: match.id } });
      return { blueprint, status: "settled" };
    }
  }

  const candidates = await searchExamBlueprints({
    acrossLanguages,
    country: request.country,
    language: request.language,
    terms: [request.name, ...searchTerms],
  });

  if (candidates.length === 0) {
    return { blueprint: null, status: "settled" };
  }

  return { candidates, request, status: "undecided" };
}

export async function findSameExam(input: {
  request: ExamRequest;
  searchTerms: string[];
}): Promise<ExamBlueprint | null> {
  const search = await searchSameExam(input);

  if (search.status === "settled") {
    return search.blueprint;
  }

  const { candidates, request } = search;
  const match = await decideExamIdentity({ candidates, request });

  return candidates.find((candidate) => candidate.id === match?.id) ?? null;
}
