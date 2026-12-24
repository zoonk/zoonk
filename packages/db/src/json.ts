// oxlint-disable-next-line unicorn/prefer-export-from -- This file uses the type as well.
import { type JsonValue } from "@prisma/orm-framework/contract/types";

export { type JsonValue };

/** An object a JSON column stores. */
export type JsonObject = Readonly<Record<string, JsonValue>>;

/** Typed content for a JSON column, which stores it as `JSON.stringify` writes it: a key left undefined isn't stored. */
export function toJson(value: object): JsonValue {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TypeScript can't see that an interface holds only JSON.
  return value as JsonValue;
}
