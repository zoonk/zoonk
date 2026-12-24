import { type CreateInput } from "@prisma/orm-postgres/orm-client";
import { type Contract, type FieldOutputTypes } from "./generated/contract/contract";

/** What inserting one of a model's rows takes: `NewRow<"Attempt">`. */
export type NewRow<Name extends Extract<keyof FieldOutputTypes["public"], string>> = CreateInput<
  Contract,
  Name,
  "public"
>;

/**
 * A source to insert. PostgreSQL computes `hasReadableText` and refuses a value for it, which Prisma
 * can't be told: it sees a required column.
 */
export function newSource<Source extends Omit<NewRow<"Source">, "hasReadableText">>(
  source: Source & { hasReadableText?: never },
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The one missing column is the computed one.
  return source as unknown as NewRow<"Source"> & Source;
}
