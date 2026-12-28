import { type AnyRelation, One, getColumns } from "drizzle-orm";
import { type AnyPgColumn, getTableConfig } from "drizzle-orm/pg-core";
// oxlint-disable-next-line import/no-namespace -- Every enum there is one of the database's.
import * as enums from "./enums";
import { MODEL_NAMES } from "./model-names";
import { relations } from "./tables/relations";

type TableName = keyof typeof MODEL_NAMES;

export type DatabaseField = {
  isId: boolean;
  isList: boolean;
  isRequired: boolean;
  isUuid: boolean;
  kind: "enum" | "object" | "scalar";
  name: string;
  type: string;
};

export type DatabaseModel = {
  fields: DatabaseField[];
  name: string;
  primaryKey: string[];
  /** Its key in `tables` and `db.query`. */
  table: TableName;
};

/** A column's SQL type without its length, and the name staff tools show for it. */
const TYPE_NAMES: Record<string, string> = {
  bigint: "BigInt",
  boolean: "Boolean",
  bytea: "Bytes",
  char: "String",
  date: "DateTime",
  "double precision": "Float",
  integer: "Int",
  jsonb: "Json",
  numeric: "Decimal",
  smallint: "Int",
  text: "String",
  timestamp: "DateTime",
  uuid: "String",
  varchar: "String",
};

const enumValues = new Map(
  Object.entries(enums).map(([name, values]) => [name, Object.values<string>(values)]),
);

/** The one enum the database names another way. */
const ENUM_NAMES: Record<string, string> = { LibraryStepKind: "StepKind" };

function toColumnField(
  name: string,
  column: AnyPgColumn,
  primaryKey: readonly string[],
): DatabaseField {
  const sqlType = column.getSQLType().replaceAll(/"|\s*\(.*\)/gu, "");
  const enumName = ENUM_NAMES[sqlType] ?? sqlType;
  const isEnum = enumValues.has(enumName);
  const type = isEnum ? enumName : TYPE_NAMES[sqlType];

  if (!type) {
    throw new Error(`The column ${name} has a type staff tools have no name for: ${sqlType}`);
  }

  return {
    isId: primaryKey.length === 1 && primaryKey[0] === name,
    isList: column.dimensions > 0,
    isRequired: column.notNull,
    isUuid: sqlType === "uuid",
    kind: isEnum ? "enum" : "scalar",
    name,
    type,
  };
}

function toModel(table: TableName): DatabaseModel {
  const { relations: related, table: source } = relations[table];
  const columns = Object.entries<AnyPgColumn>(getColumns(source));
  const composite = getTableConfig(source).primaryKeys.flatMap((key) => key.columns);

  const primaryKey =
    composite.length > 0
      ? composite.flatMap((key) =>
          columns.filter(([, column]) => column.name === key.name).map(([name]) => name),
        )
      : columns.filter(([, column]) => column.primary).map(([name]) => name);

  return {
    fields: [
      ...columns.map(([name, column]) => toColumnField(name, column, primaryKey)),
      ...Object.entries<AnyRelation>(related).map(([name, relation]) => ({
        isId: false,
        isList: relation.relationType === "many",
        isRequired: relation instanceof One ? !relation.optional : true,
        isUuid: false,
        kind: "object" as const,
        name,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A relation names one of `relations`' tables, typed as text.
        type: MODEL_NAMES[relation.targetTableName as TableName],
      })),
    ],
    name: MODEL_NAMES[table],
    primaryKey,
    table,
  };
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` types keys as text.
const tableNames = Object.keys(MODEL_NAMES) as TableName[];

/** Every table, column and relation, for the staff tools that read any of them by name. */
export const databaseSchema = {
  enums: [...enumValues].map(([name, values]) => ({ name, values })),
  models: tableNames.map((table) => toModel(table)),
};
