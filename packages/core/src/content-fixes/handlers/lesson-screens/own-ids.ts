import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import {
  isKeyedByPart,
  isPartId,
  isPartReference,
} from "../../../library/activities/part-references";

type Json = JsonObject[string] | undefined;

function listIds(value: Json, path: readonly string[] = []): string[] {
  if (typeof value === "string") {
    return isPartId(path) ? [value] : [];
  }

  return typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, entry]) => listIds(entry, [...path, key]))
    : [];
}

function rename({
  names,
  path = [],
  value,
}: {
  names: ReadonlyMap<string, string>;
  path?: readonly string[];
  value: Json;
}): Json {
  if (typeof value === "string") {
    return isPartId(path) || isPartReference(path) ? (names.get(value) ?? value) : value;
  }

  if (Array.isArray(value)) {
    return value.map(
      (entry, index) => rename({ names, path: [...path, String(index)], value: entry }) ?? null,
    );
  }

  if (!isJsonObject(value)) {
    return value;
  }

  const isKeyed = isKeyedByPart(path);

  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      isKeyed ? (names.get(key) ?? key) : key,
      rename({ names, path: [...path, key], value: entry }) ?? null,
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
  const named = rename({ names, value: content });
  return isJsonObject(named) ? named : content;
}
