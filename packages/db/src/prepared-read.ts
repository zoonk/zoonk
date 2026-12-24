import { type Expression } from "@prisma/orm-family-sql/relational-core/expression";
import { type Preparable } from "@prisma/orm-family-sql/relational-core/plan";
import { type BindSiteParams, type ParamsFromDeclaration } from "@prisma/orm-family-sql/runtime";
import { type Transaction, prisma } from "./database";
import { type CodecTypes } from "./generated/contract/contract";
import { type FilterTools } from "./json-filter";
import { outsidePrerender } from "./outside-prerender";

/** The column types a prepared read's values can have. A value must have its column's exact type. */
export const param = {
  bigint: "pg/int8@1",
  boolean: "pg/bool@1",
  date: { codecId: "pg/timestamp-date@1", typeParams: { precision: 3 } },
  day: "zoonk/day@1",
  integer: "pg/int4@1",
  language: { codecId: "sql/varchar@1", typeParams: { length: 10 } },
  text: "pg/text@1",
  texts: { codecId: "pg/text@1", many: { elementNullable: false } },
  uuid: "pg/uuid@1",
  uuidOrNull: { codecId: "pg/uuid@1", nullable: true },
  uuids: { codecId: "pg/uuid@1", many: { elementNullable: false } },
} as const;

type Uuid = Expression<{ codecId: "pg/uuid@1"; nullable: boolean }>;

/** An id, ids or a moment a shared query takes, live or prepared. */
export type IdValue = string | BindSiteParams<{ id: typeof param.uuid }>["id"];
export type IdList = readonly string[] | BindSiteParams<{ ids: typeof param.uuids }>["ids"];
export type DateValue = Date | BindSiteParams<{ date: typeof param.date }>["date"];

/** The column holds this id, or neither has one: a prepared `eq` never matches null. */
export function isSameId({ fns }: FilterTools, column: Uuid, id: Uuid) {
  return fns.raw`${column} IS NOT DISTINCT FROM ${id}`.returns("pg/bool@1");
}

/** The column holds this id, or no id was given and every row matches. */
export function isGivenId({ fns }: FilterTools, column: Uuid, id: Uuid) {
  return fns.raw`(${id} IS NULL OR ${column} = ${id})`.returns("pg/bool@1");
}

type Params = Readonly<Record<string, (typeof param)[keyof typeof param]>>;
/**
 * A read whose SQL Prisma builds once per server, the first time it runs. Building it takes most of a
 * live read's time, so the reads that most pages make are prepared. `build` runs once, so anything
 * that changes between calls has to be one of its `values`.
 */
export function preparedRead<const Declared extends Params, Rows>(
  params: Declared,
  build: (values: BindSiteParams<Declared>) => Preparable<unknown, Rows>,
) {
  type Values = ParamsFromDeclaration<Declared, CodecTypes>;
  type Client = Transaction | ReturnType<typeof prisma.runtime>;
  type Prepared = { query: (client: Client, values: Values) => PromiseLike<Awaited<Rows>> };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Prisma's own type can't resolve while `Declared` and `Rows` are generic.
  const prepare = () => prisma.prepare(params, build) as unknown as Promise<Prepared>;
  let prepared: Promise<Prepared> | undefined;

  return async (values: Values, client: Transaction = prisma): Promise<Awaited<Rows>> => {
    if (!prepared) {
      await outsidePrerender();
      prepared ??= prepare();
    }

    const read = await prepared;
    return read.query(client === prisma ? prisma.runtime() : client, values);
  };
}
