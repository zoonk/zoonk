import { type Node, isObject } from "./native-union-names.mts";

function isList(value: unknown): value is Node {
  return isObject(value) && value.type === "array";
}

/**
 * Android's generator says how to read a UUID on a field and on a list of them, and leaves it out on a list
 * inside a list, which then doesn't compile. There the ids stay strings.
 */
export function openNestedIds(value: unknown): void {
  if (isList(value) && isList(value.items) && isObject(value.items.items)) {
    const ids = value.items.items;

    if (ids.format === "uuid") {
      delete ids.format;
    }
  }

  if (value && typeof value === "object") {
    Object.values(value).forEach((child) => openNestedIds(child));
  }
}
