import { prisma } from "@zoonk/db";
import { type DatabaseModel } from "@zoonk/db/schema";

type StaffExpression = object;
type StaffComparison = (column: unknown, value: unknown) => StaffExpression;

type StaffFns = Record<
  "eq" | "gt" | "gte" | "in" | "lt" | "lte" | "ne" | "notIn",
  StaffComparison
> &
  Record<"sum" | "sumBigInt", (column: unknown) => StaffExpression> & {
    count: () => StaffExpression;
    raw: (
      text: TemplateStringsArray,
      ...values: unknown[]
    ) => { returns: (codecId: "pg/bool@1") => StaffExpression };
  };

export type StaffExpressionBuilder<Result = StaffExpression> = (
  columns: Record<string, unknown>,
  fns: StaffFns,
) => Result;

export type StaffWhere = StaffExpressionBuilder;

export type StaffOrder = { column: string; direction: "asc" | "desc" };

type ModelStorage = {
  storage: { fields: Record<string, { column: string } | undefined>; table: string };
};

export function modelStorage(model: DatabaseModel) {
  const models: Record<string, ModelStorage | undefined> =
    prisma.contract.domain.namespaces.public.models;

  const storage = models[model.name]?.storage;

  if (!storage) {
    throw new Error(`The database contract has no ${model.name} model`);
  }

  return storage;
}

export function columnName({ field, model }: { field: string; model: DatabaseModel }): string {
  const stored = modelStorage(model).fields[field];

  if (!stored) {
    throw new Error(`The database contract has no ${model.name}.${field} field`);
  }

  return stored.column;
}

/** A JSON column holds no value both when it is empty and when it stores JSON's own null. */
export function jsonIsNull({
  column,
  fns,
  isNull,
}: {
  column: unknown;
  fns: StaffFns;
  isNull: boolean;
}) {
  return isNull
    ? fns.raw`coalesce(${column}, 'null'::jsonb) = 'null'::jsonb`.returns("pg/bool@1")
    : fns.raw`${column} <> 'null'::jsonb`.returns("pg/bool@1");
}

export function jsonCompare({
  column,
  fns,
  isEqual,
  value,
}: {
  column: unknown;
  fns: StaffFns;
  isEqual: boolean;
  value: unknown;
}) {
  const json = JSON.stringify(value);

  return isEqual
    ? fns.raw`${column} = ${json}::jsonb`.returns("pg/bool@1")
    : fns.raw`${column} <> ${json}::jsonb`.returns("pg/bool@1");
}
