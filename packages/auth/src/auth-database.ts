import { all, and, likePattern, not, or, prisma } from "@zoonk/db";
import { type CleanedWhere, type CustomAdapter, createAdapterFactory } from "better-auth/adapters";

type Row = Record<string, unknown>;
type Condition = ReturnType<typeof all | typeof and | typeof not | typeof or>;

type Column = Record<
  "asc" | "desc" | "eq" | "gt" | "gte" | "ilike" | "in" | "like" | "lt" | "lte" | "neq" | "notIn",
  (value?: unknown) => Condition
> & { isNotNull: () => Condition; isNull: () => Condition };

type Columns = Record<string, Column>;

/** Better Auth names models and columns at run time, which Prisma's own types can't follow. */
type Collection = {
  aggregate: (build: (rows: { count: () => unknown }) => Row) => Promise<{ count: number }>;
  all: () => PromiseLike<Row[]>;
  create: (row: Row) => Promise<Row>;
  deleteAndCount: () => Promise<number>;
  first: () => Promise<Row | null>;
  include: (relation: string, shape?: (rows: Collection) => Collection) => Collection;
  limit: (count: number) => Collection;
  offset: (count: number) => Collection;
  orderBy: (order: (columns: Columns) => Condition) => Collection;
  select: (...columns: string[]) => Collection;
  updateAll: (
    values: (
      columns: Columns,
      tools: { fns: { add: (column: Column, amount: unknown) => unknown } },
    ) => Row,
  ) => PromiseLike<Row[]>;
  updateAndCount: (row: Row) => Promise<number>;
  where: (condition: Row | ((columns: Columns) => Condition)) => Collection;
};

type Model = {
  fields: Record<string, { many?: object; type: { codecId?: string } } | undefined>;
  relations: Record<string, Relation>;
};

type Relation = {
  cardinality: string;
  on: { localFields: readonly string[]; targetFields: readonly string[] };
  to: { model: string };
};

const BIGINT_CODEC_ID = "pg/int8@1";
const DEFAULT_LIMIT = 100;
const toModelName = (model: string) => `${model.charAt(0).toUpperCase()}${model.slice(1)}`;

function modelOf(name: string): Model | undefined {
  const models: Record<string, Model> = prisma.contract.domain.namespaces.public.models;
  return models[toModelName(name)];
}

/** Better Auth counts a rate limit's last request in milliseconds as a number, and Prisma takes only a bigint for a column that wide. */
function toStored(model: string, column: string, value: unknown): unknown {
  return typeof value === "number" &&
    modelOf(model)?.fields[column]?.type.codecId === BIGINT_CODEC_ID
    ? BigInt(value)
    : value;
}

function toRow(model: string, row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [column, toStored(model, column, value)]),
  );
}

/**
 * Store subscriptions share Better Auth's subscriptions table, and its Stripe plugin finds a
 * learner's subscription by owner and status alone: a store row that still says active would
 * become the row a website checkout writes into. Its queries see only Stripe's rows.
 */
function rowsOf(model: string): Collection {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See `Collection`.
  const collections = prisma.orm.public as unknown as Record<string, Collection>;
  const rows = collections[toModelName(model)];

  if (!rows) {
    throw new Error(`Better Auth asked for a model the database doesn't have: ${model}`);
  }

  return model === "subscription" ? rows.where({ provider: "stripe" }) : rows;
}

/** PostgreSQL keeps a list that was never written as NULL. Better Auth gets an empty one, as from its own adapter. */
function fromRow(model: string, row: Row): Row {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      value === null && modelOf(model)?.fields[column]?.many ? [] : value,
    ]),
  );
}

function columnOf(columns: Columns, name: string): Column {
  const column = columns[name];

  if (!column) {
    throw new Error(`Better Auth asked for a column the database doesn't have: ${name}`);
  }

  return column;
}

function toCondition(
  model: string,
  columns: Columns,
  { field, mode, operator, value: given }: CleanedWhere,
): Condition {
  const column = columnOf(columns, field);
  const value = Array.isArray(given) ? given : toStored(model, field, given);
  const isInsensitive = mode === "insensitive";

  const matches = (pattern: string) =>
    isInsensitive ? column.ilike(pattern) : column.like(pattern);

  const equals = (item: unknown) =>
    isInsensitive && typeof item === "string"
      ? column.ilike(likePattern.equals(item))
      : column.eq(item);

  const list = (Array.isArray(value) ? value : [value]).filter((item) => item !== null);

  switch (operator) {
    case "eq":
      return value === null ? column.isNull() : equals(value);
    case "ne":
      if (value === null) {
        return column.isNotNull();
      }

      return isInsensitive ? not(equals(value)) : column.neq(value);
    case "in":
      return isInsensitive ? or(...list.map((item) => equals(item))) : column.in(list);
    case "not_in":
      return isInsensitive ? not(or(...list.map((item) => equals(item)))) : column.notIn(list);
    case "contains":
      return matches(likePattern.contains(String(value)));
    case "starts_with":
      return matches(likePattern.startsWith(String(value)));
    case "ends_with":
      return matches(likePattern.endsWith(String(value)));
    case "gt":
    case "gte":
    case "lt":
    case "lte":
      return column[operator](value);
    default:
      throw new Error("Better Auth used a filter this adapter doesn't know");
  }
}

function matching(model: string, where: readonly CleanedWhere[] = []): Collection {
  const rows = rowsOf(model);

  // Prisma refuses to change or delete every row unless it's told to.
  if (where.length === 0) {
    return rows.where(() => all());
  }

  return rows.where((columns) => {
    const required = where.filter(({ connector }) => connector !== "OR");
    const either = where.filter(({ connector }) => connector === "OR");

    return and(
      ...required.map((clause) => toCondition(model, columns, clause)),
      ...(either.length > 0
        ? [or(...either.map((clause) => toCondition(model, columns, clause)))]
        : []),
    );
  });
}

/** The first row that matches, narrowed to that row but still filtered, so a write that lost a race changes nothing. */
async function claim(model: string, where: readonly CleanedWhere[]) {
  const row = await matching(model, where).first();
  return row && { row, rows: matching(model, where).where({ id: row.id }) };
}

function findRelation(model: string, joined: string, on: { from: string; to: string }) {
  const relation = Object.entries(modelOf(model)?.relations ?? {}).find(
    ([, { on: columns, to }]) =>
      to.model === toModelName(joined) &&
      columns.localFields.join(",") === on.from &&
      columns.targetFields.join(",") === on.to,
  );

  if (!relation) {
    throw new Error(`Better Auth joined models the database doesn't relate: ${model}, ${joined}`);
  }

  return { isList: relation[1].cardinality === "1:N", name: relation[0] };
}

type Join = Record<string, { limit?: number; on: { from: string; to: string } }>;

function withJoins(model: string, rows: Collection, join: Join = {}) {
  const joins = Object.entries(join).map(([key, { limit, on }]) => ({
    key,
    limit,
    ...findRelation(model, key, on),
  }));

  let query = rows;

  for (const { isList, limit, name } of joins) {
    query =
      isList && limit !== undefined
        ? query.include(name, (related) => related.limit(limit))
        : query.include(name);
  }

  const rename = (row: Row): Row =>
    Object.fromEntries(
      Object.entries(row).map(([column, value]) => [
        joins.find(({ name }) => name === column)?.key ?? column,
        value,
      ]),
    );

  return { query, rename };
}

/**
 * Revoking a refresh token deletes only the access tokens issued with it, so one issued before a
 * rotation would keep working after the CLI logs out or an admin revokes the login. A rotation drops
 * the replaced token's access tokens, which the CLI no longer uses. They go first, so a rotation that
 * fails costs the CLI only a refresh.
 */
async function dropReplacedAccessTokens(model: string, id: unknown, values: Row) {
  if (model === "oauthRefreshToken" && values.rotatedAt) {
    await rowsOf("oauthAccessToken").where({ refreshId: id }).deleteAndCount();
  }
}

type Target = { model: string; where?: CleanedWhere[] };
type Read = Target & { join?: Join; select?: string[] };

type Page = Read & {
  limit: number;
  offset?: number;
  sortBy?: { direction: "asc" | "desc"; field: string };
};

const operations = {
  /** Takes a row so nothing else can use it: of two requests with one code, one deletes it. */
  async consumeOne({ model, where = [] }: Target) {
    const claimed = await claim(model, where);

    return claimed && (await claimed.rows.deleteAndCount()) > 0
      ? fromRow(model, claimed.row)
      : null;
  },
  async count({ model, where }: Target) {
    const { count } = await matching(model, where).aggregate((rows) => ({ count: rows.count() }));
    return count;
  },
  async create({ data, model, select }: { data: Row; model: string; select?: string[] }) {
    const rows = rowsOf(model);

    return fromRow(
      model,
      await (select?.length ? rows.select(...select) : rows).create(toRow(model, data)),
    );
  },
  async delete({ model, where }: Target) {
    await matching(model, where).deleteAndCount();
  },
  async deleteMany({ model, where }: Target) {
    return matching(model, where).deleteAndCount();
  },
  async findMany({ join, limit, model, offset, select, sortBy, where }: Page) {
    const { query, rename } = withJoins(model, matching(model, where), join);
    const page = query.limit(limit || DEFAULT_LIMIT).offset(offset ?? 0);

    const sorted = sortBy
      ? page.orderBy((columns) => columnOf(columns, sortBy.field)[sortBy.direction]())
      : page;

    const rows = await (select?.length ? sorted.select(...select) : sorted).all();
    return rows.map((row) => rename(fromRow(model, row)));
  },
  async findOne({ join, model, select, where }: Read) {
    const { query, rename } = withJoins(model, matching(model, where), join);
    const row = await (select?.length ? query.select(...select) : query).first();
    return row && rename(fromRow(model, row));
  },
  async incrementOne({
    increment,
    model,
    set = {},
    where = [],
  }: Target & { increment: Record<string, number>; set?: Row }) {
    const claimed = await claim(model, where);

    if (!claimed) {
      return null;
    }

    await dropReplacedAccessTokens(model, claimed.row.id, set);

    const [row] = await claimed.rows.updateAll((columns, { fns }) => ({
      ...toRow(model, set),
      ...Object.fromEntries(
        Object.entries(increment).map(([column, amount]) => [
          column,
          fns.add(columnOf(columns, column), toStored(model, column, amount)),
        ]),
      ),
    }));

    return row ? fromRow(model, row) : null;
  },
  async update({ model, update, where = [] }: Target & { update: Row }) {
    const claimed = await claim(model, where);

    if (!claimed) {
      return null;
    }

    await dropReplacedAccessTokens(model, claimed.row.id, update);
    const [row] = await claimed.rows.updateAll(() => toRow(model, update));
    return row ? fromRow(model, row) : null;
  },
  async updateMany({ model, update, where }: Target & { update: Row }) {
    return matching(model, where).updateAndCount(toRow(model, update));
  },
};

/**
 * Better Auth on our Prisma client. Prisma's own adapter stores lists as text, and turning the
 * OAuth tables' list columns into text would break the release still running while a new one deploys.
 */
export const authDatabase = createAdapterFactory({
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Better Auth types each result as whatever the caller asked for.
  adapter: () => operations as unknown as CustomAdapter,
  config: {
    adapterId: "zoonk",
    adapterName: "Zoonk",
    supportsArrays: true,
    supportsUUIDs: true,
    transaction: false,
  },
});
