import "server-only";
import { type SQL, type TransactionClient, db, matching, max, sql, tables } from "@zoonk/db";

type AnswerPerItem = {
  columns: SQL;
  order: "first" | "last";
  tx?: TransactionClient;
  userId: string;
  where: SQL;
};

/**
 * The learner's first or last attempt at each item, picked in SQL, so the attempts
 * between them are never sent. `Row` must match `columns`.
 */
export async function loadAnswerPerItem<Row extends Record<string, unknown>>(
  request: AnswerPerItem,
): Promise<Row[]>;
export async function loadAnswerPerItem({
  columns,
  order,
  tx = db,
  userId,
  where,
}: AnswerPerItem): Promise<Record<string, unknown>[]> {
  const direction = order === "first" ? sql`ASC` : sql`DESC`;

  const { rows } = await tx.execute<Record<string, unknown>>(sql`
    SELECT DISTINCT ON (item_id) ${columns}
    FROM attempts
    WHERE user_id = ${userId}::uuid AND item_id IS NOT NULL AND ${where}
    ORDER BY item_id, answered_at ${direction}, id ${direction}`);

  return rows;
}

/** Null means never answered. */
export async function loadLastAnswers({
  itemIds,
  tx = db,
  userId,
}: {
  itemIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<Map<string, Date>> {
  if (itemIds.length === 0) {
    return new Map();
  }

  const rows = await tx
    .select({ itemId: tables.attempts.itemId, last: max(tables.attempts.answeredAt) })
    .from(tables.attempts)
    .where(matching.attempts({ itemId: { in: [...itemIds] }, userId }))
    .groupBy(tables.attempts.itemId);

  return new Map(
    rows.flatMap(({ itemId, last }) => (itemId && last ? [[itemId, last] as const] : [])),
  );
}

/** Last-right questions must stay out of review days: repeating them tests recognition rather than recall. */
export async function loadRightAnswers({
  itemIds,
  tx,
  userId,
}: {
  itemIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<Set<string>> {
  const lastAnswers = await loadAnswerPerItem<{ isCorrect: boolean; itemId: string }>({
    columns: sql`is_correct AS "isCorrect", item_id AS "itemId"`,
    order: "last",
    tx,
    userId,
    where: sql`item_id = ANY(${sql.param([...itemIds])}::uuid[])`,
  });

  return new Set(lastAnswers.flatMap((answer) => (answer.isCorrect ? [answer.itemId] : [])));
}
