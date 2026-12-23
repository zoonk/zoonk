import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";

type Json = JsonObject[string] | undefined;

/** Fields that name another part of the same screen by its id. */
const REFERENCES: ReadonlySet<string> = new Set([
  "add",
  "cell",
  "chip",
  "errorStepId",
  "fact",
  "from",
  "groupId",
  "line",
  "output",
  "row",
  "subtract",
  "to",
  "y",
]);

/** A region of our maps to find, whose id is the map's own. */
const MAP_TARGET = "target";

function listIds(value: Json): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => listIds(entry));
  }

  return isJsonObject(value)
    ? Object.entries(value).flatMap(([key, entry]) => {
        if (key === "id") {
          return typeof entry === "string" ? [entry] : [];
        }

        return key === MAP_TARGET ? [] : listIds(entry);
      })
    : [];
}

function rename({
  key,
  names,
  value,
}: {
  key: string;
  names: ReadonlyMap<string, string>;
  value: Json;
}): Json {
  if (typeof value === "string") {
    return key === "id" || REFERENCES.has(key) ? (names.get(value) ?? value) : value;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => rename({ key, names, value: entry }) ?? null);
  }

  if (!isJsonObject(value) || key === MAP_TARGET) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([field, entry]) => [
      // A table's cells are kept by the id of their column.
      key === "cells" ? (names.get(field) ?? field) : field,
      rename({ key: field, names, value: entry }) ?? null,
    ]),
  );
}

/** A name of ours, or a random one. */
function isPlain(id: string): boolean {
  return /^p\d{1,3}$/u.test(id) || isUuid(id);
}

/**
 * Nobody reads an id, so whoever writes a screen doesn't choose what one says: each new one gets
 * our name, and what refers to it follows. One the screen had, or a random one, stays.
 */
export function nameOwnIds<Content extends JsonObject | undefined>({
  content,
  original,
}: {
  content: Content;
  original?: JsonObject;
}): Content;
export function nameOwnIds({
  content,
  original,
}: {
  content: JsonObject | undefined;
  original?: JsonObject;
}): JsonObject | undefined {
  const kept = new Set(listIds(original));
  const chosen = new Set(listIds(content));

  // The database keeps an object's keys in its own order, so the names follow the ids, not their place.
  const news = [...chosen].filter((id) => !kept.has(id) && !isPlain(id)).toSorted();

  if (!content || news.length === 0) {
    return content;
  }

  const free = Array.from(
    { length: chosen.size + kept.size },
    (_, index) => `p${index + 1}`,
  ).filter((name) => !kept.has(name) && !chosen.has(name));

  const names = new Map(news.map((id, index) => [id, free[index] ?? id]));
  const named = rename({ key: "", names, value: content });
  return isJsonObject(named) ? named : content;
}
