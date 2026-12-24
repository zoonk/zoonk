import { type DatabaseField, type DatabaseModel } from "@zoonk/db/schema";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type StaffExpressionBuilder,
  type StaffOrder,
  type StaffWhere,
  columnName,
  jsonCompare,
  jsonIsNull,
} from "./_utils/query-columns";
import { type StaffFilter, StaffInputError, VALUE_DOES_NOT_FIT, staffIntegerMax } from "./input";
import { getEnumValues, readableFields, readableModels } from "./registry";

const numericText = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu;
const MAX_MEMBERSHIP_VALUES = 1000;

const integer = z.preprocess(
  numberFromText,
  z
    .int()
    .min(-staffIntegerMax - 1)
    .max(staffIntegerMax),
);

const bigint = z
  .string()
  .regex(/^-?\d+$/u)
  .transform((value) => BigInt(value))
  .pipe(
    z
      .bigint()
      .min(-(2n ** 63n))
      .max(2n ** 63n - 1n),
  );

export function requireStaffModel(name: string) {
  const model = readableModels.find((entry) => entry.name === name);

  if (!model) {
    throw new StaffInputError(
      `Model is not readable. Valid models: ${readableModels.map((entry) => entry.name).join(", ")}`,
    );
  }

  return model;
}

function requireField({ model, name }: { model: DatabaseModel; name: string }) {
  const fields = readableFields(model);
  const field = fields.find((entry) => entry.name === name);

  if (!field) {
    throw new StaffInputError(
      `Field "${name}" is not readable. Valid fields: ${fields.map((entry) => entry.name).join(", ")}`,
    );
  }

  return field;
}

function scalarSchema(field: DatabaseField): z.ZodType {
  if (field.kind === "enum") {
    return z.enum(getEnumValues(field.type));
  }

  switch (field.type) {
    case "String":
      return field.nativeType?.[0] === "Uuid" ? uuidSchema() : z.string();
    case "Int":
      return integer;
    case "Float":
      return z.preprocess(numberFromText, z.number());
    case "Boolean":
      return z.union([
        z.boolean(),
        z.enum(["true", "false"]).transform((value) => value === "true"),
      ]);
    case "BigInt":
      return bigint;
    case "DateTime":
      return z
        .union([z.iso.datetime({ offset: true }), z.iso.date()])
        .transform((value) => toStoredDate(value));
    case "Json":
      return z.preprocess(jsonFromText, z.json());
    default:
      throw new StaffInputError("Field type is not supported");
  }
}

/** PostgreSQL has no year zero, and its driver would send one as the year before it. */
function toStoredDate(value: string): Date {
  const date = new Date(value);

  if (date.getUTCFullYear() < 1) {
    throw new StaffInputError(VALUE_DOES_NOT_FIT);
  }

  return date;
}

function fieldValue({ field, value }: { field: DatabaseField; value: unknown }): unknown {
  const scalar = scalarSchema(field);
  const schema = field.isList ? z.array(scalar) : scalar;

  return parseFieldValue({
    field,
    schema: field.isRequired ? schema : schema.nullable(),
    value: field.isList ? jsonFromText(value) : value,
  });
}

function parseFieldValue({
  field,
  schema,
  value,
  isList = field.isList,
}: {
  field: DatabaseField;
  schema: z.ZodType;
  value: unknown;
  isList?: boolean;
}): unknown {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    const options = field.kind === "enum" ? getEnumValues(field.type) : undefined;

    const type = field.nativeType?.[0] === "Uuid" ? "UUID" : field.type;
    const expected = isList ? `an array of ${type} values` : type;

    const format =
      field.type === "DateTime"
        ? " Use an ISO 8601 date or date-time, for example 2026-11-10 or 2026-11-10T12:00:00Z."
        : "";

    throw new StaffInputError(
      `Invalid value for ${field.name}. Expected ${expected}.${format}${options ? ` Valid options: ${options.join(", ")}.` : ""}`,
    );
  }

  return parsed.data;
}

function numberFromText(value: unknown): unknown {
  return typeof value === "string" && numericText.test(value) ? Number(value) : value;
}

function jsonFromText(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
    // oxlint-disable-next-line zoonk/no-silent-catch -- Text that isn't JSON leaves the value undefined, which the input schema refuses.
  } catch {
    return undefined;
  }
}

function allowedOps(field: DatabaseField): string[] {
  if (field.isList) {
    return ["eq"];
  }

  const ordered =
    ["String", "Int", "BigInt", "Float", "DateTime"].includes(field.type) && field.kind !== "enum";

  return [
    "eq",
    "ne",
    ...(field.type === "Json" ? [] : ["in", "notIn"]),
    ...(field.isRequired && field.type !== "Json" ? [] : ["isNull", "notNull"]),
    ...(ordered ? ["gt", "gte", "lt", "lte"] : []),
  ];
}

function filterWhere({ model, filter }: { model: DatabaseModel; filter: StaffFilter }): StaffWhere {
  const field = requireField({ model, name: filter.field });
  const ops = allowedOps(field);

  if (!ops.includes(filter.op)) {
    throw new StaffInputError(
      `Invalid operation for ${field.name}. Valid operations: ${ops.join(", ")}`,
    );
  }

  if (
    ops.includes("isNull") &&
    (filter.op === "eq" || filter.op === "ne") &&
    (filter.value === null || filter.value === undefined || filter.value === "null")
  ) {
    throw new StaffInputError("Use isNull or notNull for null checks.");
  }

  const column = columnName({ field: field.name, model });

  if (filter.op === "isNull" || filter.op === "notNull") {
    if (filter.value !== undefined) {
      throw new StaffInputError(`${filter.op} takes no value`);
    }

    const isNull = filter.op === "isNull";

    if (field.type === "Json") {
      return (columns, fns) => jsonIsNull({ column: columns[column], fns, isNull });
    }

    return (columns, fns) => (isNull ? fns.eq : fns.ne)(columns[column], null);
  }

  if (filter.op === "in" || filter.op === "notIn") {
    if (Array.isArray(filter.value) && filter.value.length > MAX_MEMBERSHIP_VALUES) {
      throw new StaffInputError(`${filter.op} accepts at most ${MAX_MEMBERSHIP_VALUES} values.`);
    }

    const values = parseFieldValue({
      field,
      isList: true,
      schema: z.array(scalarSchema(field)),
      value: filter.value,
    });

    const { op } = filter;
    return (columns, fns) => fns[op](columns[column], values);
  }

  const value = fieldValue({ field, value: filter.value });
  const { op } = filter;

  if (field.type === "Json") {
    return (columns, fns) =>
      value === null
        ? jsonIsNull({ column: columns[column], fns, isNull: op === "eq" })
        : jsonCompare({ column: columns[column], fns, isEqual: op === "eq", value });
  }

  return (columns, fns) => fns[op](columns[column], value);
}

export function staffWhere({
  model,
  filters,
}: {
  model: DatabaseModel;
  filters: StaffFilter[];
}): StaffWhere[] {
  return filters.map((filter) => filterWhere({ filter, model }));
}

export function staffId({ model, id }: { model: DatabaseModel; id: StaffFilter["value"] }) {
  const primary = readableFields(model).find((field) => field.isId);

  if (!primary) {
    throw new StaffInputError(
      "This model has no single-field primary key. Use list with filters instead.",
    );
  }

  return staffWhere({ filters: [{ field: primary.name, op: "eq", value: id }], model });
}

function requireScalarField({
  model,
  name,
  use,
}: {
  model: DatabaseModel;
  name: string;
  use: "grouped" | "sorted";
}) {
  const field = requireField({ model, name });

  if (field.isList || field.type === "Json") {
    throw new StaffInputError(
      `Field cannot be ${use}. Valid fields: ${readableFields(model)
        .filter((entry) => !entry.isList && entry.type !== "Json")
        .map((entry) => entry.name)
        .join(", ")}`,
    );
  }

  return field;
}

const SUMMABLE_TYPES = new Set(["Int", "BigInt", "Float", "Decimal"]);

/** The total of one readable number field, or nothing when none is asked for. */
export function staffSum({
  model,
  sum,
}: {
  model: DatabaseModel;
  sum?: string;
}): StaffExpressionBuilder | null {
  if (sum === undefined) {
    return null;
  }

  const field = requireField({ model, name: sum });

  if (field.isList || !SUMMABLE_TYPES.has(field.type)) {
    throw new StaffInputError(
      `Field cannot be summed. Valid fields: ${readableFields(model)
        .filter((entry) => !entry.isList && SUMMABLE_TYPES.has(entry.type))
        .map((entry) => entry.name)
        .join(", ")}`,
    );
  }

  const column = columnName({ field: field.name, model });
  const total = field.type === "BigInt" ? "sumBigInt" : "sum";
  return (columns, fns) => fns[total](columns[column]);
}

/** The column of one readable field to group by. */
export function staffGroupBy({ by, model }: { by: string; model: DatabaseModel }): string {
  const field = requireScalarField({ model, name: by, use: "grouped" });
  return columnName({ field: field.name, model });
}

export function staffOrder({
  model,
  orderBy,
}: {
  model: DatabaseModel;
  orderBy?: { field: string; direction: "asc" | "desc" };
}): StaffOrder[] {
  if (orderBy) {
    requireScalarField({ model, name: orderBy.field, use: "sorted" });
  }

  const primary = readableFields(model).filter(
    (field) => field.isId || model.primaryKey.some((name) => name === field.name),
  );

  return [
    ...(orderBy ? [orderBy] : []),
    ...primary
      .filter((field) => field.name !== orderBy?.field)
      .map((field) => ({ direction: "asc" as const, field: field.name })),
  ].map(({ direction, field }) => ({ column: columnName({ field, model }), direction }));
}

/** Every readable field, or only the named ones, so a read never loads columns nobody asked for. */
export function staffSelect({ fields, model }: { fields?: string[]; model: DatabaseModel }) {
  const selected = fields?.map((name) => requireField({ model, name })) ?? readableFields(model);

  return selected.map((field) => ({
    column: columnName({ field: field.name, model }),
    name: field.name,
  }));
}
