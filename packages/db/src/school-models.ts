import { type Prisma } from "./generated/prisma/client";
import { databaseSchema } from "./schema";

/** Whose the shared library's rows are: official curricula, their links and Zoonk's plans. */
export const SHARED_LIBRARY = "00000000-0000-0000-0000-000000000000";

/**
 * Read before we know the school, so the ordinary connection owns them. They hold ids, digests and
 * public facts, never a child's name. Every other table with a school is closed to it.
 */
const LOOKUP_MODELS: readonly Prisma.ModelName[] = [
  "OfficialSchool",
  "School",
  "SchoolAgreement",
  "SchoolDue",
  "SchoolKey",
  "SchoolLogin",
  "SchoolSession",
];

const lookupNames: readonly string[] = LOOKUP_MODELS;

export const schoolModels = databaseSchema.models.filter(
  (model) =>
    lookupNames.includes(model.name) || model.fields.some((field) => field.name === "schoolId"),
);

export const closedSchoolModels = schoolModels.filter((model) => !lookupNames.includes(model.name));
