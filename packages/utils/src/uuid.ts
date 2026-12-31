const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

/** PostgreSQL throws when a malformed id reaches a UUID column. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** For an id field that also takes other values, such as an area's `phase:N`. */
export function lowercaseUuid(value: string): string {
  return isUuid(value) ? value.toLowerCase() : value;
}

const HEX = 16;
const SHAPE = "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx";

/** A new random id. A browser has no `randomUUID` on a page without HTTPS, nor in a frame inside one. */
export function createUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SHAPE.length));

  return SHAPE.replaceAll("x", (_x, index: number) => ((bytes[index] ?? 0) % HEX).toString(HEX));
}
