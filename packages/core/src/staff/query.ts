import {
  type AnyPgColumn,
  type SQL,
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  jsonAt,
  lt,
  lte,
  ne,
  notInArray,
  sum,
  tables,
} from "@zoonk/db";
import { type DatabaseField, type DatabaseModel } from "@zoonk/db/database-schema";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StaffFilter, StaffInputError, staffIntegerMax } from "./input";
import { getEnumValues, readableFields, readableModels } from "./registry";

const numericText = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/iu;
const MAX_MEMBERSHIP_VALUES = 1000;
const MAX_FILTER_VALUES = 32_767;

const COMPARE = { eq, gt, gte, lt, lte, ne };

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

export function staffTable(model: DatabaseModel) {
  // oxlint-disable-next-line import/namespace -- The model names one of these tables.
  return tables[model.table];
}

function columnOf(model: DatabaseModel, name: string): AnyPgColumn {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The model's fields are listed from this table's columns.
  return Reflect.get(staffTable(model), name) as AnyPgColumn;
}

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
      return field.isUuid ? uuidSchema() : z.string();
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
        .transform((value) => new Date(value));
    case "Json":
      return z.preprocess(jsonFromText, z.json());
    default:
      throw new StaffInputError("Field type is not supported");
  }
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

function parseFieldValue<Value>({
  field,
  schema,
  value,
  isList = field.isList,
}: {
  field: DatabaseField;
  schema: z.ZodType<Value>;
  value: unknown;
  isList?: boolean;
}): Value {
  const parsed = schema.safeParse(value);

  if (!parsed.success) {
    const options = field.kind === "enum" ? getEnumValues(field.type) : undefined;

    const type = field.isUuid ? "UUID" : field.type;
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

/** A JSON column's null and the database's own read the same. */
function nullChecks({ column, field }: { column: AnyPgColumn; field: DatabaseField }) {
  return field.type === "Json"
    ? jsonAt(column)
    : { isNotNull: () => isNotNull(column), isNull: () => isNull(column) };
}

function requireValue({ filter, ops }: { filter: StaffFilter; ops: readonly string[] }): void {
  if (
    ops.includes("isNull") &&
    (filter.op === "eq" || filter.op === "ne") &&
    (filter.value === null || filter.value === undefined || filter.value === "null")
  ) {
    throw new StaffInputError("Use isNull or notNull for null checks.");
  }
}

function filterWhere({ model, filter }: { model: DatabaseModel; filter: StaffFilter }): SQL {
  const field = requireField({ model, name: filter.field });
  const column = columnOf(model, field.name);
  const ops = allowedOps(field);

  if (!ops.includes(filter.op)) {
    throw new StaffInputError(
      `Invalid operation for ${field.name}. Valid operations: ${ops.join(", ")}`,
    );
  }

  requireValue({ filter, ops });

  if (filter.op === "isNull" || filter.op === "notNull") {
    if (filter.value !== undefined) {
      throw new StaffInputError(`${filter.op} takes no value`);
    }

    const { isNotNull: isFilled, isNull: isEmpty } = nullChecks({ column, field });
    return filter.op === "isNull" ? isEmpty() : isFilled();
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

    return filter.op === "in" ? inArray(column, values) : notInArray(column, values);
  }

  const parsed = fieldValue({ field, value: filter.value });

  if (field.type !== "Json") {
    return COMPARE[filter.op](column, parsed);
  }

  const value = jsonAt(column);

  if (parsed === null) {
    return filter.op === "eq" ? value.isNull() : value.isNotNull();
  }

  return filter.op === "eq" ? value.eq(parsed) : value.ne(parsed);
}

export function staffWhere({ model, filters }: { model: DatabaseModel; filters: StaffFilter[] }) {
  if (filters.flatMap((filter) => filter.value).length > MAX_FILTER_VALUES) {
    throw new StaffInputError("Too many filter values in one request.");
  }

  return and(...filters.map((filter) => filterWhere({ filter, model })));
}

export function staffId({ model, id }: { model: DatabaseModel; id: unknown }) {
  const primary = readableFields(model).find((field) => field.isId);

  if (!primary) {
    throw new StaffInputError(
      "This model has no single-field primary key. Use list with filters instead.",
    );
  }

  return eq(columnOf(model, primary.name), fieldValue({ field: primary, value: id }));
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

const SUMMABLE_TYPES = new Set(["Int", "BigInt", "Float"]);

/** The total of one readable number field. */
export function staffSum({ model, name }: { model: DatabaseModel; name: string }) {
  const field = requireField({ model, name });

  if (field.isList || !SUMMABLE_TYPES.has(field.type)) {
    throw new StaffInputError(
      `Field cannot be summed. Valid fields: ${readableFields(model)
        .filter((entry) => !entry.isList && SUMMABLE_TYPES.has(entry.type))
        .map((entry) => entry.name)
        .join(", ")}`,
    );
  }

  const total = sum(columnOf(model, field.name));

  // A total can pass what a number holds exactly, so a big integer's stays text.
  return field.type === "BigInt" ? total : total.mapWith(Number);
}

/** The column to group by, for one readable field. */
export function staffGroupColumn({ by, model }: { by: string; model: DatabaseModel }) {
  return columnOf(model, requireScalarField({ model, name: by, use: "grouped" }).name);
}

export function staffOrder({
  model,
  orderBy,
}: {
  model: DatabaseModel;
  orderBy?: { field: string; direction: "asc" | "desc" };
}): SQL[] {
  if (orderBy) {
    requireScalarField({ model, name: orderBy.field, use: "sorted" });
  }

  const primary = readableFields(model).filter(
    (field) => field.isId || model.primaryKey.includes(field.name),
  );

  const direct = { asc, desc };

  return [
    ...(orderBy ? [direct[orderBy.direction](columnOf(model, orderBy.field))] : []),
    ...primary
      .filter((field) => field.name !== orderBy?.field)
      .map((field) => asc(columnOf(model, field.name))),
  ];
}

/** Every readable field, or only the named ones, so a read never loads columns nobody asked for. */
export function staffSelect({ fields, model }: { fields?: string[]; model: DatabaseModel }) {
  const selected = fields?.map((name) => requireField({ model, name })) ?? readableFields(model);
  return Object.fromEntries(selected.map((field) => [field.name, columnOf(model, field.name)]));
}
