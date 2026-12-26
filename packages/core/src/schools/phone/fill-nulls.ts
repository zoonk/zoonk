import { type z } from "zod";

function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === "object" && value !== null;
}

function setNull(sent: unknown, path: readonly PropertyKey[]): void {
  const name = path.at(-1);

  const parent = path
    .slice(0, -1)
    .reduce<unknown>((value, key) => (isObject(value) ? value[key] : undefined), sent);

  if (name !== undefined && isObject(parent)) {
    parent[name] = null;
  }
}

/**
 * Swift leaves a field out when it has no value, so one that's missing where it may be null counts as null. What
 * wouldn't be whole with those stays as it came, and is refused in its own words. A choice of shapes is looked into
 * when a field says which one was sent (`z.discriminatedUnion`), never by trying them all.
 */
export function fillNulls(schema: z.ZodType, sent: unknown): unknown {
  const { error } = schema.safeParse(sent, { reportInput: true });

  // However the problem is called: a missing word, choice of words and choice of shapes each have their own.
  const missing =
    error?.issues.filter((issue) => "input" in issue && issue.input === undefined) ?? [];

  if (missing.length === 0) {
    return sent;
  }

  const filled: unknown = structuredClone(sent);
  missing.forEach(({ path }) => setNull(filled, path));
  return schema.safeParse(filled).success ? filled : sent;
}
