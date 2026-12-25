import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";

const DEFAULT_LIMIT = 20;
export const staffIntegerMax = 2_147_483_647;
const staffLimit = z.int().min(1).max(100).default(DEFAULT_LIMIT);

const filterOps = [
  "eq",
  "ne",
  "in",
  "notIn",
  "isNull",
  "notNull",
  "gt",
  "gte",
  "lt",
  "lte",
] as const;

const staffFilterSchema = z.strictObject({
  field: z.string(),
  op: z.enum(filterOps),
  value: z.json().optional(),
});

const filters = z.array(staffFilterSchema).default([]);
const model = z.string().min(1);

const fields = z.array(z.string()).min(1).optional();

export const staffGetSchema = z.strictObject({ fields, id: z.json(), model });
const MAX_GROUPS = 1000;

const sum = z.string().min(1).optional();

export const staffCountSchema = z.strictObject({ model, sum, where: filters });
export const staffGroupSchema = z.strictObject({
  by: z.string().min(1),
  limit: z.int().min(1).max(MAX_GROUPS).default(MAX_GROUPS),
  model,
  offset: z.int().min(0).max(staffIntegerMax).default(0),
  sum,
  where: filters,
});
export const staffListSchema = z.strictObject({
  fields,
  limit: staffLimit,
  model,
  offset: z.int().min(0).max(staffIntegerMax).default(0),
  orderBy: z.strictObject({ direction: z.enum(["asc", "desc"]), field: z.string() }).optional(),
  where: filters,
});
export const staffFindUserSchema = z.strictObject({ query: z.string().trim().min(1) });
export const staffSearchUsersSchema = z.strictObject({
  limit: staffLimit,
  query: z.string().min(1),
});

export type StaffFilter = z.infer<typeof staffFilterSchema>;

export class StaffInputError extends Error {
  override name = "StaffInputError";
}

export async function parseStaffInput<T>(schema: z.ZodType<T>, input: unknown): Promise<T> {
  const { data, error } = await safeAsync(async (): Promise<unknown> =>
    typeof input === "function" ? Reflect.apply(input, undefined, []) : input,
  );

  if (error) {
    throw new StaffInputError("Invalid JSON body");
  }

  const parsed = schema.safeParse(data);

  if (!parsed.success) {
    throw new StaffInputError(
      parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
        .join("; "),
    );
  }

  return parsed.data;
}

export async function readStaffInput<T extends object>(
  schema: z.ZodType<T>,
  input: unknown,
): Promise<T | { message: string }> {
  const { data, error } = await safeAsync(() => parseStaffInput(schema, input));

  if (error instanceof StaffInputError) {
    return { message: error.message };
  }

  if (error) {
    throw error;
  }

  return data;
}
