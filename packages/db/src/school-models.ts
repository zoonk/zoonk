import { getColumns, getTableName } from "drizzle-orm";
import { type AnyPgColumn, getTableConfig } from "drizzle-orm/pg-core";
import { databaseSchema } from "./database-schema";
import { relations } from "./tables/relations";

/** Whose the shared library's rows are: official curricula, their links and Zoonk's plans. */
export const SHARED_LIBRARY = "00000000-0000-0000-0000-000000000000";

/**
 * Read before we know the school, so the ordinary connection owns them. They hold ids, digests and
 * public facts, never a child's name. Every other table with a school is closed to it.
 */
const LOOKUP_MODELS: ReadonlySet<string> = new Set([
  "OfficialSchool",
  "School",
  "SchoolAdmission",
  "SchoolAgreement",
  "SchoolDue",
  "SchoolKey",
  "SchoolLogin",
  "SchoolSession",
  "SchoolTownAsk",
]);

/** `table` is the name the database knows, for SQL that goes over all of them. */
export const schoolModels = databaseSchema.models
  .filter(
    (model) =>
      LOOKUP_MODELS.has(model.name) || model.fields.some((field) => field.name === "schoolId"),
  )
  .map((model) => ({
    ...model,
    /** Its key in `relations`. */
    key: model.table,
    table: getTableName(relations[model.table].table),
  }));

export const closedSchoolModels = schoolModels.filter((model) => !LOOKUP_MODELS.has(model.name));

/** Each column of a school's table as the database has it, and the table whose `id` it holds when it links to one. */
export function listSchoolColumns({
  table,
}: Pick<(typeof schoolModels)[number], "table">): {
  isList: boolean;
  linksTo: string | null;
  name: string;
  sqlType: string;
}[] {
  const model = schoolModels.find((one) => one.table === table);

  if (!model) {
    return [];
  }

  const source = relations[model.key].table;

  const links = new Map(
    getTableConfig(source).foreignKeys.flatMap((foreignKey) => {
      const { columns, foreignColumns, foreignTable } = foreignKey.reference();
      const own = columns[foreignColumns.findIndex(({ name }) => name === "id")];
      return own ? [[own.name, getTableName(foreignTable)] as const] : [];
    }),
  );

  return Object.entries<AnyPgColumn>(getColumns(source)).map(([name, column]) => ({
    isList: column.dimensions > 0,
    linksTo: links.get(column.name) ?? null,
    name,
    sqlType: column.getSQLType(),
  }));
}
