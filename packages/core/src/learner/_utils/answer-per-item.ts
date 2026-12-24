import "server-only";
import {
  type Sql,
  type TransactionClient,
  param,
  preparedRead,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";

/**
 * The learner's first or last attempt at each item, picked in SQL: Prisma's `distinct` reads every
 * matching attempt and keeps one per item in memory. `reads` names the type of each of `columns`.
 */
export function loadAnswerPerItem<const Row extends Parameters<typeof queryRows>[1]>({
  columns,
  order,
  reads,
  tx = prisma,
  userId,
  where,
}: {
  columns: Sql;
  order: "first" | "last";
  reads: Row;
  tx?: TransactionClient;
  userId: string;
  where: Sql;
}) {
  const direction = order === "first" ? sql`ASC` : sql`DESC`;

  return queryRows(
    sql`
    SELECT DISTINCT ON (item_id) ${columns}
    FROM attempts
    WHERE user_id = ${userId}::uuid AND item_id IS NOT NULL AND ${where}
    ORDER BY item_id, answered_at ${direction}, id ${direction}`,
    reads,
    tx,
  );
}

const readLastAnswerDates = preparedRead({ itemIds: param.uuids, userId: param.uuid }, (values) =>
  prisma.orm.public.Attempt.where({ userId: values.userId })
    .where((attempt) => attempt.itemId.in(values.itemIds))
    .groupBy("itemId")
    .prepared.aggregate((aggregate) => ({ answeredAt: aggregate.max("answeredAt") })),
);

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

  const rows = await readLastAnswerDates({ itemIds, userId }, tx);

  return new Map(
    rows.flatMap((row) => (row.itemId && row.answeredAt ? [[row.itemId, row.answeredAt]] : [])),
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
  const lastAnswers = await loadAnswerPerItem({
    columns: sql`is_correct AS "isCorrect", item_id AS "itemId"`,
    order: "last",
    reads: { isCorrect: "pg/bool@1", itemId: "pg/text@1" },
    tx,
    userId,
    where: sql`item_id = ANY(${[...itemIds]}::uuid[])`,
  });

  return new Set(lastAnswers.flatMap((answer) => (answer.isCorrect ? [answer.itemId] : [])));
}
