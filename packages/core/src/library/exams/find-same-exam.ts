import "server-only";
import {
  type ExamDescription,
  decideExamIdentity,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type ExamBlueprint, prisma, sql } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { EXAM_BLUEPRINT_DOCUMENT } from "../identity/_utils/search-documents";
import { findRankedIds, orderByIds, toTextSearch } from "../identity/_utils/text-search-sql";
import { type ExamIdentity, buildExamIdentityKey, findExamBlueprintByKey } from "./exam-identity";

/**
 * A model picks the request's country, and an exam run the same everywhere can come back as "ZZ"
 * once and as its organizer's country the next, so candidates come from every country but the ones
 * the learner's own country rules out (`isOtherCountryExam`). The identity decision tells apart the
 * exams each country runs its own way.
 */
async function searchExamBlueprints({
  acrossLanguages,
  contentCountry,
  language,
  terms,
}: {
  acrossLanguages: boolean;
  contentCountry: string | null;
  language: string;
  terms: string[];
}): Promise<ExamBlueprint[]> {
  const search = toTextSearch({ language, terms });

  if (!search) {
    return [];
  }

  const inLanguage = acrossLanguages ? sql`TRUE` : sql`e.language = ${language}`;

  const forLearner =
    contentCountry === null
      ? sql`TRUE`
      : sql`(e.owner_id IS NOT NULL OR e.country IN (${contentCountry}, ${ANY_COUNTRY}))`;

  const ids = await findRankedIds({
    document: EXAM_BLUEPRINT_DOCUMENT,
    filters: sql`${inLanguage} AND ${forLearner} AND e.visibility = 'public'`,
    search,
  });

  const blueprints = await prisma.examBlueprint.findMany({ where: { id: { in: ids } } });
  const ranked = orderByIds(ids, blueprints);

  return acrossLanguages ? inLanguageWhereStored({ blueprints: ranked, language }) : ranked;
}

/**
 * The same exam stored in several languages is one candidate, in the learner's language when it's
 * stored in it: research links the goal to that one, and a screen drawn from another would send
 * names the goal's exam doesn't have.
 */
async function inLanguageWhereStored({
  blueprints,
  language,
}: {
  blueprints: ExamBlueprint[];
  language: string;
}): Promise<ExamBlueprint[]> {
  const elsewhere = blueprints.filter(
    (blueprint) => blueprint.language !== language && !blueprint.ownerId,
  );

  const own =
    elsewhere.length > 0
      ? await prisma.examBlueprint.findMany({
          where: {
            identityKey: { in: elsewhere.map((blueprint) => blueprint.identityKey) },
            language,
            ownerId: null,
            visibility: "public",
          },
        })
      : [];

  const picked = blueprints.map(
    (blueprint) =>
      (!blueprint.ownerId && own.find((item) => item.identityKey === blueprint.identityKey)) ||
      blueprint,
  );

  return picked.filter(
    (blueprint, index) => picked.findIndex((item) => item.id === blueprint.id) === index,
  );
}

export type ExamRequest = Omit<ExamIdentity, "country"> & { country: string | null };

export type SameExamSearch =
  | { blueprint: ExamBlueprint | null; status: "settled" }
  | { candidates: ExamBlueprint[]; request: ExamDescription; status: "undecided" };

/**
 * Finds the stored exam a request names without a model call, or the candidates to decide on.
 * `contentCountry` is the country the learner gave, whose goal never takes another country's exam.
 */
export async function searchSameExam({
  acrossLanguages = false,
  contentCountry,
  request,
  searchTerms,
}: {
  acrossLanguages?: boolean;
  contentCountry: string | null;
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
      ORDER BY b.language=${request.language} DESC, b.updated_at DESC, b.id LIMIT 1`;

    if (match) {
      const blueprint = await prisma.examBlueprint.findUnique({ where: { id: match.id } });
      return { blueprint, status: "settled" };
    }
  }

  const candidates = await searchExamBlueprints({
    acrossLanguages,
    contentCountry,
    language: request.language,
    terms: [request.name, ...searchTerms],
  });

  if (candidates.length === 0) {
    return { blueprint: null, status: "settled" };
  }

  return { candidates, request, status: "undecided" };
}

export async function findSameExam(input: {
  contentCountry: string | null;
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
