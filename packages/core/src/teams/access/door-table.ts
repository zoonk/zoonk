import { type TransactionClient } from "@zoonk/db";
import {
  type TeamsChange,
  type TeamsModel,
  type TeamsNewRow,
  type TeamsRow,
  type TeamsWhere,
} from "@zoonk/db/teams-models";

export type Where = Record<string, unknown>;

type ReadMethod = "aggregate" | "count" | "findFirst" | "findFirstOrThrow" | "findMany" | "groupBy";
type Counted = { count: number };

/** Prisma's own reads: relations lead only to other tables of the same company. */
export type TeamsReads<Model extends TeamsModel> = Pick<
  TransactionClient[Uncapitalize<Model>],
  ReadMethod
>;

type NewRow<Model extends TeamsModel, Filled extends string> = Omit<TeamsNewRow<Model>, Filled>;

type NewRows<Model extends TeamsModel, Filled extends string> = {
  data: readonly NewRow<Model, Filled>[];
  skipDuplicates?: boolean;
};

export type TeamsAdds<Model extends TeamsModel, Filled extends string = "organizationId"> = {
  create: (args: { data: NewRow<Model, Filled> }) => Promise<TeamsRow<Model>>;
  createMany: (args: NewRows<Model, Filled>) => Promise<Counted>;
  createManyAndReturn: (args: NewRows<Model, Filled>) => Promise<TeamsRow<Model>[]>;
};

export type TeamsChanges<Model extends TeamsModel, Filled extends string = "organizationId"> = {
  deleteMany: (args: { where: TeamsWhere<Model> }) => Promise<Counted>;
  updateMany: (args: {
    data: Omit<TeamsChange<Model>, Filled>;
    where: TeamsWhere<Model>;
  }) => Promise<Counted>;
  updateManyAndReturn: (args: {
    data: Omit<TeamsChange<Model>, Filled>;
    where: TeamsWhere<Model>;
  }) => Promise<TeamsRow<Model>[]>;
};

export type TeamsWrites<
  Model extends TeamsModel,
  Filled extends string = "organizationId",
> = TeamsAdds<Model, Filled> & TeamsChanges<Model, Filled>;

type Args = Record<string, unknown> & { data?: unknown; where?: Where };

type WriteMethod = keyof TeamsWrites<TeamsModel>;
type Run = (args?: Args) => unknown;

/** What every door is made of, before its types say which of these a table has. */
export type DoorTable = Record<ReadMethod | WriteMethod, Run>;

export function toDelegateName<Model extends string>(model: Model): Uncapitalize<Model> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What `Uncapitalize` says of a string, done to it.
  return `${model.charAt(0).toLowerCase()}${model.slice(1)}` as Uncapitalize<Model>;
}

function callOn(
  tx: object,
  { args, method, model }: { args: Args; method: string; model: string },
) {
  const delegate: unknown = Reflect.get(tx, toDelegateName(model));

  const call: unknown =
    typeof delegate === "object" && delegate !== null ? Reflect.get(delegate, method) : null;

  if (typeof call !== "function") {
    throw new TypeError(`${model} has no ${method}`);
  }

  const result: unknown = Reflect.apply(call, delegate, [args]);
  return result;
}

/** No row: every table behind a door says whose it is. */
const NOTHING: Where = { organizationId: { in: [] } };

function isWhere(value: unknown): value is Where {
  return typeof value === "object" && value !== null && value.constructor === Object;
}

function closeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((one) => closeValue(one));
  }

  return isWhere(value) ? closeEmptyOr(value) : value;
}

/**
 * Beside another filter, Prisma reads an empty `OR` as no filter, so asking for nobody would find everybody. Here
 * it finds nobody, at any depth.
 */
function closeEmptyOr(where: Where): Where {
  const { OR, ...others } = where;

  const closed = Object.fromEntries(
    Object.entries(others).map(([key, value]) => [key, closeValue(value)]),
  );

  if (!Array.isArray(OR)) {
    return closed;
  }

  return OR.length === 0 ? { AND: [closed, NOTHING] } : { ...closed, OR: closeValue(OR) };
}

export function and(filter: Where, where: Where | undefined): Where {
  return where ? { AND: [filter, closeEmptyOr(where)] } : filter;
}

function toRows(data: unknown): object[] {
  return (Array.isArray(data) ? data : [data]).filter(
    (row): row is object => typeof row === "object" && row !== null,
  );
}

/**
 * One table as a door shows it: every read and change keeps to `filter`, and every new row is stamped with
 * `filled`, over whatever was sent.
 */
export function openTable({
  filled,
  filter,
  model,
  prepare = (args) => args,
  tx,
}: {
  filled: Where;
  filter: Where;
  model: TeamsModel;
  /** Cuts what a read asks for beyond its own table. */
  prepare?: (args: Args) => Args;
  tx: TransactionClient;
}): DoorTable {
  const run = (method: string, args: Args) => callOn(tx, { args, method, model });

  const read =
    (method: ReadMethod): Run =>
    (args = {}) =>
      run(method, { ...prepare(args), where: and(filter, args.where) });

  const add =
    (method: WriteMethod): Run =>
    ({ data, ...args } = {}) =>
      run(method, { ...args, data: toRows(data).map((row) => ({ ...row, ...filled })) });

  const change =
    (method: WriteMethod): Run =>
    ({ data, where } = {}) =>
      run(method, {
        ...(data !== undefined && { data: { ...toRows(data)[0], ...filled } }),
        where: and(filter, where),
      });

  return {
    aggregate: read("aggregate"),
    count: read("count"),
    create: ({ data } = {}) => run("create", { data: { ...toRows(data)[0], ...filled } }),
    createMany: add("createMany"),
    createManyAndReturn: add("createManyAndReturn"),
    deleteMany: change("deleteMany"),
    findFirst: read("findFirst"),
    findFirstOrThrow: read("findFirstOrThrow"),
    findMany: read("findMany"),
    groupBy: read("groupBy"),
    updateMany: change("updateMany"),
    updateManyAndReturn: change("updateManyAndReturn"),
  };
}
