import { type JsonObject } from "@zoonk/utils/json";

/** A value as the database gives it back, so a copy compares equal to what's saved. */
export function toJson(value: object): JsonObject {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, unicorn/prefer-structured-clone -- A clone would keep what JSON drops, such as a key set to undefined.
  return JSON.parse(JSON.stringify(value)) as JsonObject;
}
