import { getTableName } from "drizzle-orm";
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
  .map((model) => ({ ...model, table: getTableName(relations[model.table].table) }));

export const closedSchoolModels = schoolModels.filter((model) => !LOOKUP_MODELS.has(model.name));
