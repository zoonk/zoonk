import { type JsonObject, isJsonObject } from "@zoonk/utils/json";

type Value = JsonObject[string] | undefined;

export type Merged<Content = JsonObject> = {
  /** Where both people changed the same thing; `content` has mine there. */
  conflicts: string[][];
  content: Content;
};

function isSame(left: Value, right: Value): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length && left.every((entry, index) => isSame(entry, right[index]))
    );
  }

  if (isJsonObject(left) && isJsonObject(right)) {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    return [...keys].every((key) => isSame(left[key], right[key]));
  }

  return left === right;
}

export function isSameContent(left: JsonObject, right: JsonObject): boolean {
  return isSame(left, right);
}

/** Which rows a list has: another set of them, or another right answer, is one change to the list. */
function shapeOf(list: readonly Value[]): string {
  return JSON.stringify(
    list.map((entry) =>
      isJsonObject(entry) ? [entry.id ?? null, entry.isCorrect ?? null, entry.isStrong ?? null] : 0,
    ),
  );
}

type Sides = { mine: Value; path: string[]; theirs: Value; was: Value };

function mergeEntries({
  keys,
  read,
  path,
}: {
  keys: readonly string[];
  path: string[];
  read: (key: string) => Omit<Sides, "path">;
}) {
  return keys.map((key) => [key, mergeValue({ ...read(key), path: [...path, key] })] as const);
}

function mergeValue({ mine, path, theirs, was }: Sides): Merged<Value> {
  if (isSame(mine, was) || isSame(mine, theirs)) {
    return { conflicts: [], content: theirs };
  }

  if (isSame(theirs, was)) {
    return { conflicts: [], content: mine };
  }

  if (isJsonObject(mine) && isJsonObject(theirs) && isJsonObject(was)) {
    const entries = mergeEntries({
      keys: [...new Set([...Object.keys(theirs), ...Object.keys(mine)])],
      path,
      read: (key) => ({ mine: mine[key], theirs: theirs[key], was: was[key] }),
    });

    return {
      conflicts: entries.flatMap(([, merged]) => merged.conflicts),
      content: Object.fromEntries(
        entries.flatMap(([key, { content }]) => (content === undefined ? [] : [[key, content]])),
      ),
    };
  }

  if (
    Array.isArray(mine) &&
    Array.isArray(theirs) &&
    Array.isArray(was) &&
    shapeOf(theirs) === shapeOf(was) &&
    mine.length === was.length
  ) {
    const entries = mergeEntries({
      keys: mine.map((_, index) => String(index)),
      path,
      read: (key) => ({
        mine: mine[Number(key)],
        theirs: theirs[Number(key)],
        was: was[Number(key)],
      }),
    });

    return {
      conflicts: entries.flatMap(([, merged]) => merged.conflicts),
      content: entries.flatMap(([, { content }]) => (content === undefined ? [] : [content])),
    };
  }

  return { conflicts: [path], content: mine };
}

/**
 * What a screen or a question says once `mine` and `theirs`, both written over `was`, are both in
 * it. A line only one of them changed is theirs; one both changed stays mine, and is named.
 */
export function mergeContent({
  mine,
  theirs,
  was,
}: {
  mine: JsonObject;
  theirs: JsonObject;
  was: JsonObject;
}): Merged {
  const { conflicts, content } = mergeValue({ mine, path: [], theirs, was });
  return { conflicts, content: isJsonObject(content) ? content : mine };
}
