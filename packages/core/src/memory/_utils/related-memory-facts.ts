import "server-only";
import { type MemoryFact, type TransactionClient, db, desc, sql } from "@zoonk/db";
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
  const facts = await (input.client ?? db).query.memoryFacts.findMany({
    columns: { id: true, statement: true },
    limit: REPEAT_PAGE_SIZE,
    orderBy: { id: "desc" },
    where: { ...currentFactsWhere(input), ...(input.before && { id: { lt: input.before } }) },
  });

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

  const rows = (
    await db.execute<Pick<MemoryFact, "id">>(sql`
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
    SELECT id FROM selected ORDER BY score DESC, created_at DESC, id DESC`)
  ).rows;

  return rows.map((row) => row.id);
}

export async function findRelatedMemoryFacts(scope: Comparison & { remainingIds?: string[] }) {
  const ids = scope.remainingIds ?? (await comparisonIds(scope));
  const batch = ids.slice(0, RECONCILE_BATCH_SIZE);

  const facts =
    batch.length === 0
      ? []
      : await db.query.memoryFacts.findMany({
          columns: { category: true, id: true, statement: true },
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { ...currentFactsWhere(scope), id: { in: [...batch] } },
        });

  return { facts, remainingIds: ids.slice(RECONCILE_BATCH_SIZE) };
}
