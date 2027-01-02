import { createHash } from "node:crypto";

/** The digits of a hash laid out as a UUID that says it's made from a name (version 8 of RFC 9562). */
const AS_UUID = /^(?<one>.{8})(?<two>.{4}).(?<three>.{3}).(?<four>.{3})(?<five>.{12}).*$/u;

/** The same parts always give the same id. */
export function toStableId(...parts: string[]): string {
  return createHash("sha256")
    .update(parts.join("\n"))
    .digest("hex")
    .replace(AS_UUID, "$<one>-$<two>-8$<three>-8$<four>-$<five>");
}
