import "server-only";
import {
  type ExamDescription,
  decideExamIdentity,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type Exam, type TransactionClient, db, foundRow, sql, tables } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { toLibraryVisibility } from "../_utils/library-rows";
import { EXAM_DOCUMENT } from "../identity/_utils/search-documents";
import {
  MAX_IDENTITY_CANDIDATES,
  orderByIds,
  toIndexedMatchesSql,
  toTermMatchesSql,
  toTermQueries,
  toTextSearch,
} from "../identity/_utils/text-search-sql";
import { buildExamIdentityKey } from "./exam-identity";

const EXAM_LOCK_NAMESPACE = 51_888;

/** An exam by a name people give it, never by the job, phase or paper they want of it. */
export type ExamRequest = Pick<Exam, "language" | "name" | "ownerId"> & {
  /** The country the learner gave, whose goal never takes another country's exam. */
  contentCountry: string | null;
  /** Null when nobody knows it. */
  country: string | null;
  /** Other names people use for it. */
  searchTerms: readonly string[];
};

export type ExamCandidate = ExamDescription & { id: string };

/** One selection fills several jobs and has several boards over the years, so neither tells two exams apart. */
export function describeExam({
  country,
  name,
}: Pick<ExamDescription, "country" | "name">): ExamDescription {
  return { board: null, country, name, role: null };
}

/** The exam itself when this row is another name for it. */
export async function findExam(
  examId: string,
  client: TransactionClient = db,
): Promise<Exam | null> {
  const exam = await client.query.exams.findFirst({
    where: { id: examId },
    with: { mergedInto: true },
  });

  if (!exam) {
    return null;
  }

  const { mergedInto, ...own } = exam;
  return mergedInto ?? own;
}

/** The exam with this very name, as it's stored or as learners of its notices read it. */
async function findExamByName(
  { country, language, name, ownerId }: ExamRequest,
  client: TransactionClient,
): Promise<Exam | null> {
  if (country === null) {
    return null;
  }

  const identityKey = buildExamIdentityKey({ country, name, ownerId });

  const {
    rows: [match],
  } = await client.execute<{ id: string }>(sql`
    SELECT e.id FROM exams e
    WHERE e.identity_key = ${identityKey}
      OR (e.visibility = 'public' AND ${ownerId === null} AND e.country = ${country} AND EXISTS (
        SELECT 1 FROM exam_blueprints b
        JOIN exam_blueprint_words w ON w.exam_blueprint_id = b.id
        WHERE b.exam_id = e.id AND w.language = ${getBaseLanguage(language)}
          AND lower(btrim(w.words ->> e.name)) = lower(btrim(${name}::text))
      ))
    ORDER BY e.identity_key = ${identityKey} DESC, e.id
    LIMIT 1`);

  return match ? findExam(match.id, client) : null;
}

/**
 * Every exam that shares a word with these names, the best match first. A word few exams have counts
 * for more than one most have, so "Concurso CGU" finds "CGU" before every other "Concurso".
 */
async function listExamIdsByWords(
  { contentCountry, language, name, searchTerms }: ExamRequest,
  client: TransactionClient,
): Promise<string[]> {
  const search = toTextSearch({ language, terms: [...name.split(" "), ...searchTerms] });

  if (!search) {
    return [];
  }

  const forLearner =
    contentCountry === null ? sql`TRUE` : sql`e.country IN (${contentCountry}, ${ANY_COUNTRY})`;

  const matches = toTermMatchesSql({
    language: search.language,
    queries: toTermQueries(search),
    select: (query) =>
      sql`SELECT e.id FROM ${toIndexedMatchesSql({ document: EXAM_DOCUMENT, query })} WHERE ${forLearner}`,
  });

  const { rows } = await client.execute<{ id: string }>(sql`
    SELECT id FROM (${matches}) word_matches
    GROUP BY id
    ORDER BY sum(1.0 / matches) DESC, id`);

  return rows.map((row) => row.id);
}

async function loadCandidates(ids: readonly string[]): Promise<ExamCandidate[]> {
  const closest = ids.slice(0, MAX_IDENTITY_CANDIDATES);

  const exams = await db.query.exams.findMany({
    columns: { country: true, id: true, name: true },
    where: { id: { in: closest } },
  });

  return orderByIds(closest, exams).map((exam) => ({ ...describeExam(exam), id: exam.id }));
}

/**
 * The stored exam a name is for, or the ones a model decides between. `ids` are every exam sharing a
 * word with it: the ones in `seen` were compared already.
 */
export async function searchExam(
  request: ExamRequest,
  seen: ReadonlySet<string> = new Set(),
): Promise<{
  candidates: ExamCandidate[];
  exam: Exam | null;
  ids: string[];
  request: ExamDescription;
}> {
  const exam = await findExamByName(request, db);
  const ids = exam || request.ownerId ? [] : await listExamIdsByWords(request, db);

  return {
    candidates: await loadCandidates(ids.filter((id) => !seen.has(id))),
    exam,
    ids,
    request: describeExam(request),
  };
}

/** @internal */
export async function lockExamNames(tx: TransactionClient): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${EXAM_LOCK_NAMESPACE}::int, 0)::text`);
}

/**
 * Stores the exam under this name, unless it's stored already. With `seen`, also unless one that may
 * be it was stored since those were read: null then, and it's compared first. One at a time, so no
 * two runs store one exam under two names.
 */
function storeExam({
  request,
  seen,
}: {
  request: ExamRequest & { country: string };
  seen?: ReadonlySet<string>;
}): Promise<Exam | null> {
  return db.transaction(async (tx) => {
    await lockExamNames(tx);

    const stored = await findExamByName(request, tx);

    if (stored) {
      return stored;
    }

    const ids = seen && !request.ownerId ? await listExamIdsByWords(request, tx) : [];

    if (ids.some((id) => !seen?.has(id))) {
      return null;
    }

    const { country, language, name, ownerId } = request;

    return foundRow(
      await tx
        .insert(tables.exams)
        .values({
          country,
          identityKey: buildExamIdentityKey({ country, name, ownerId }),
          language,
          name,
          ...toLibraryVisibility(ownerId),
        })
        .returning(),
    );
  });
}

/** An exam staff name themselves, which nothing compares with the others. */
export async function addSharedExam(
  exam: Pick<Exam, "country" | "language" | "name">,
): Promise<Exam> {
  const request = { ...exam, contentCountry: null, ownerId: null, searchTerms: [] };
  return foundRow(await storeExam({ request }));
}

/**
 * Internal workflow bridge. The exam a name is for, stored now when the Library has none by it. It's
 * settled before anyone looks for its notice, so people who name one exam their own way share it.
 */
export async function findOrCreateExam(
  request: ExamRequest & { country: string },
  seen: ReadonlySet<string> = new Set(),
): Promise<Exam> {
  const search = await searchExam(request, seen);
  const { candidates } = search;

  const match =
    candidates.length > 0
      ? await decideExamIdentity({ candidates, request: search.request })
      : null;

  const exam = search.exam ?? (match && (await findExam(match.id)));

  if (exam) {
    return exam;
  }

  const known = new Set([...seen, ...search.ids]);
  return (await storeExam({ request, seen: known })) ?? findOrCreateExam(request, known);
}
