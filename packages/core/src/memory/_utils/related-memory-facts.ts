import "server-only";
import { type MemoryFact, type TransactionClient, prisma, queryRows, sql } from "@zoonk/db";
import { toTextSearch, toTextSearchSql } from "../../library/identity/_utils/text-search-sql";
import { MAX_FACTS_CHECKED } from "../memory-limits";
import { isSameStatement } from "./memory-candidates";
import { currentFactsWhere } from "./memory-fact-view";

const RECONCILE_BATCH_SIZE = 8;
const REPEAT_PAGE_SIZE = 100;

export type ReconcileTarget = Pick<MemoryFact, "id" | "statement">;

type Scope = { now: Date; userId: string };

type Comparison = Scope & { language: string; statement: string };

export async function findRepeatedFact(
  input: Scope & { before?: string; statement: string; client?: TransactionClient },
): Promise<ReconcileTarget | null> {
  const { before, client = prisma } = input;

  const facts = await client.orm.public.MemoryFact.where(currentFactsWhere(input))
    .with((query) => before && query.where((row) => row.id.lt(before)))
    .orderBy((row) => row.id.desc())
    .limit(REPEAT_PAGE_SIZE)
    .select("id", "statement")
    .all();

  const match = facts.find((fact) => isSameStatement(fact.statement, input.statement));
  const last = facts.at(-1);

  if (match || !last || facts.length < REPEAT_PAGE_SIZE) {
    return match ?? null;
  }

  return findRepeatedFact({ ...input, before: last.id });
}

/** Take one note from each category before a second, so a busy category cannot crowd out the rest. */
async function comparisonIds({ language, now, statement, userId }: Comparison) {
  const search = toTextSearch({ language, terms: statement.split(/\s+/u) });

  const rank = search
    ? toTextSearchSql({
        document: { language: sql`${language}`, parts: sql`ARRAY[statement]` },
        search,
      }).rank
    : sql`0`;

  const rows = await queryRows(
    sql`
    WITH eligible AS (
      SELECT id, category, created_at, ${rank} AS score FROM memory_facts
      WHERE user_id = ${userId}::uuid AND status = 'active'
        AND (expires_at IS NULL OR expires_at > ${now})
    ), selected AS (
      SELECT id, score, created_at FROM eligible
      ORDER BY row_number() OVER (PARTITION BY category ORDER BY score DESC, created_at DESC, id DESC),
               score DESC, created_at DESC, id DESC
      LIMIT ${MAX_FACTS_CHECKED}
    )
    SELECT id FROM selected ORDER BY score DESC, created_at DESC, id DESC`,
    { id: "pg/text@1" },
  );

  return rows.map((row) => row.id);
}

export async function findRelatedMemoryFacts(scope: Comparison & { remainingIds?: string[] }) {
  const ids = scope.remainingIds ?? (await comparisonIds(scope));
  const batch = ids.slice(0, RECONCILE_BATCH_SIZE);

  const facts =
    batch.length === 0
      ? []
      : await prisma.orm.public.MemoryFact.where(currentFactsWhere(scope))
          .where((row) => row.id.in(batch))
          .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
          .select("category", "id", "statement")
          .all();

  return { facts, remainingIds: ids.slice(RECONCILE_BATCH_SIZE) };
}
