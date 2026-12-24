import { type TransactionClient } from "@zoonk/db";
import { type DatabaseModel } from "@zoonk/db/schema";
import { z } from "zod";
import {
  type StaffExpressionBuilder,
  type StaffOrder,
  type StaffWhere,
  modelStorage,
} from "./_utils/query-columns";
import { type staffSelect } from "./query";

type StaffQuery = {
  build: () => Parameters<TransactionClient["query"]>[0];
  groupBy: (column: string) => StaffQuery;
  limit: (count: number) => StaffQuery;
  offset: (count: number) => StaffQuery;
  orderBy: (
    build: StaffExpressionBuilder<unknown>,
    options: { direction: "asc" | "desc" },
  ) => StaffQuery;
  select: (build: StaffExpressionBuilder<Record<string, unknown>>) => StaffQuery;
  where: (build: StaffWhere) => StaffQuery;
};

function staffQuery({
  client,
  model,
  select,
  where,
}: {
  client: TransactionClient;
  model: DatabaseModel;
  select: StaffExpressionBuilder<Record<string, unknown>>;
  where: StaffWhere[];
}): StaffQuery {
  const table: unknown = Reflect.get(client.sql.public, modelStorage(model).table);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Prisma's per-table signatures share these operations.
  const query = (table as StaffQuery).select(select);
  return where.reduce((rows, condition) => rows.where(condition), query);
}

export async function readStaffRows({
  client,
  limit,
  model,
  offset = 0,
  orderBy = [],
  select,
  where,
}: {
  client: TransactionClient;
  limit: number;
  model: DatabaseModel;
  offset?: number;
  orderBy?: StaffOrder[];
  select: ReturnType<typeof staffSelect>;
  where: StaffWhere[];
}): Promise<unknown[]> {
  const query = staffQuery({
    client,
    model,
    select: (columns) =>
      Object.fromEntries(select.map(({ column, name }) => [name, columns[column]])),
    where,
  });

  const ordered = orderBy.reduce(
    (rows, { column, direction }) => rows.orderBy((columns) => columns[column], { direction }),
    query,
  );

  return client.query(ordered.offset(offset).limit(limit).build());
}

type StaffTotals = { count: number; sum?: unknown };

export async function countStaffRows({
  client,
  model,
  sum,
  where,
}: {
  client: TransactionClient;
  model: DatabaseModel;
  sum: StaffExpressionBuilder | null;
  where: StaffWhere[];
}): Promise<StaffTotals> {
  const query = staffQuery({
    client,
    model,
    select: (columns, fns) => ({ count: fns.count(), ...(sum ? { sum: sum(columns, fns) } : {}) }),
    where,
  });

  const [totals] = await client.query(query.build());
  return z.object({ count: z.number(), sum: z.unknown().optional() }).parse(totals);
}

/** How many rows hold each value of one column, the largest groups first; ties keep the value's order. */
export async function groupStaffRows({
  by,
  client,
  limit,
  model,
  offset,
  sum,
  where,
}: {
  by: string;
  client: TransactionClient;
  limit: number;
  model: DatabaseModel;
  offset: number;
  sum: StaffExpressionBuilder | null;
  where: StaffWhere[];
}): Promise<unknown[]> {
  const query = staffQuery({
    client,
    model,
    select: (columns, fns) => ({
      count: fns.count(),
      ...(sum ? { sum: sum(columns, fns) } : {}),
      value: columns[by],
    }),
    where,
  });

  return client.query(
    query
      .groupBy(by)
      .orderBy((_columns, fns) => fns.count(), { direction: "desc" })
      .orderBy((columns) => columns[by], { direction: "asc" })
      .offset(offset)
      .limit(limit)
      .build(),
  );
}
