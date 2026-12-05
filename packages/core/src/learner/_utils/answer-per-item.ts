import "server-only";
import { type Sql, type TransactionClient, prisma, sql } from "@zoonk/db";

/**
 * The learner's first or last attempt at each item, picked in SQL: Prisma's `distinct` reads every
 * matching attempt and keeps one per item in memory. `Row` must match `columns`.
 */
export function loadAnswerPerItem<Row>({
  columns,
  order,
  tx = prisma,
  userId,
  where,
}: {
  columns: Sql;
  order: "first" | "last";
  tx?: TransactionClient;
  userId: string;
  where: Sql;
}): Promise<Row[]> {
  const direction = order === "first" ? sql`ASC` : sql`DESC`;

  return tx.$queryRaw<Row[]>`
    SELECT DISTINCT ON (item_id) ${columns}
    FROM attempts
    WHERE user_id = ${userId}::uuid AND item_id IS NOT NULL AND ${where}
    ORDER BY item_id, answered_at ${direction}, id ${direction}`;
}

/** Null means never answered. */
export async function loadLastAnswers({
  itemIds,
  tx = prisma,
  userId,
}: {
  itemIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}): Promise<Map<string, Date>> {
  if (itemIds.length === 0) {
    return new Map();
  }

  const rows = await tx.attempt.groupBy({
    _max: { answeredAt: true },
    by: ["itemId"],
    where: { itemId: { in: [...itemIds] }, userId },
  });

  return new Map(
    rows.flatMap((row) =>
      row.itemId && row._max.answeredAt ? [[row.itemId, row._max.answeredAt]] : [],
    ),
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
    where: sql`item_id = ANY(${[...itemIds]}::uuid[])`,
  });

  return new Set(lastAnswers.flatMap((answer) => (answer.isCorrect ? [answer.itemId] : [])));
}
