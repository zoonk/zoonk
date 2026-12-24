import { type ModelAccessor, type ModelCallbackTools } from "@prisma/orm-postgres/orm-client";
import { type Contract } from "./generated/contract/contract";

/** What Prisma hands a filter beside the row: `fns` writes the SQL its own operators can't. */
export type FilterTools = Pick<ModelCallbackTools<Contract, "Lesson", "public">, "fns">;

type JsonColumn = ModelAccessor<Contract, "Step", "public">["content"];
type JsonField = JsonColumn | ModelAccessor<Contract, "Lesson", "public">["spec"];

const toPathText = (path: readonly string[]) =>
  `{${path.map((key) => `"${key.replaceAll(/["\\]/gu, String.raw`\$&`)}"`).join(",")}}`;

/**
 * Filters on a value inside a JSON column, which Prisma compares only whole. A key that isn't there
 * is neither equal nor unequal to a value, so `neq` leaves its rows out; `isNull` finds them.
 */
export function jsonAt({ fns }: FilterTools, column: JsonField, path: readonly string[] = []) {
  const keys = toPathText(path);

  return {
    contains: (value: readonly unknown[]) =>
      fns.raw`((${column} #> ${keys}::text[]) @> ${JSON.stringify(value)}::jsonb AND jsonb_typeof(${column} #> ${keys}::text[]) = 'array')`.returns(
        "pg/bool@1",
      ),
    eq: (value: unknown) =>
      fns.raw`(${column} #> ${keys}::text[]) = ${JSON.stringify(value)}::jsonb`.returns(
        "pg/bool@1",
      ),
    isNotNull: () => fns.raw`(${column} #> ${keys}::text[]) <> 'null'::jsonb`.returns("pg/bool@1"),
    isNull: () =>
      fns.raw`coalesce(${column} #> ${keys}::text[], 'null'::jsonb) = 'null'::jsonb`.returns(
        "pg/bool@1",
      ),
    neq: (value: unknown) =>
      fns.raw`(${column} #> ${keys}::text[]) <> ${JSON.stringify(value)}::jsonb`.returns(
        "pg/bool@1",
      ),
  };
}
