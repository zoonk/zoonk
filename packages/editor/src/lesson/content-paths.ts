import { type JsonObject, isJsonObject } from "@zoonk/utils/json";

export type JsonValue = JsonObject[string];

/** Changes a screen's or a question's content, and answers the new one. */
export type Edit = (content: JsonObject) => JsonObject;

export function readAt(value: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>((current, key) => {
    if (Array.isArray(current)) {
      return current[Number(key)];
    }

    return isJsonObject(current) ? current[key] : undefined;
  }, value);
}

export function readText(content: JsonObject, path: readonly string[]): string {
  const value = readAt(content, path);
  return typeof value === "string" ? value : "";
}

/** Where `path` of what this person has is in what's live, whose rows can be in other places. */
export function toLivePath({
  content,
  live,
  path,
}: Record<"content" | "live", JsonObject> & { path: readonly string[] }): string[] {
  const at: string[] = [];

  for (const [index, key] of path.entries()) {
    const row = readAt(content, path.slice(0, index + 1));
    const rows = readAt(live, at);

    const isNamed = Array.isArray(rows) && isJsonObject(row) && typeof row.id === "string";

    at.push(
      isNamed ? String(rows.findIndex((other) => isJsonObject(other) && other.id === row.id)) : key,
    );
  }

  return at;
}

export function readList(content: JsonObject, path: readonly string[]): JsonValue[] {
  const value = readAt(content, path);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A list inside JSON holds JSON.
  return Array.isArray(value) ? (value as JsonValue[]) : [];
}

/** Without `next` it takes the field out. */
function change(
  value: JsonValue | undefined,
  [key, ...rest]: readonly string[],
  next?: JsonValue,
): JsonValue | undefined {
  if (key === undefined) {
    return next;
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => {
      const changed = index === Number(key) ? change(entry, rest, next) : entry;
      return changed === undefined ? [] : [changed];
    });
  }

  const fields = isJsonObject(value) ? value : {};
  const { [key]: field, ...others } = fields;
  const changed = change(field, rest, next);

  return changed === undefined ? others : { ...fields, [key]: changed };
}

export function writeAt(path: readonly string[], next: JsonValue): Edit {
  return (content) => {
    const changed = change(content, path, next);
    return isJsonObject(changed) ? changed : content;
  };
}

export function removeAt(path: readonly string[]): Edit {
  return (content) => {
    const changed = change(content, path);
    return isJsonObject(changed) ? changed : content;
  };
}

export function writeList(
  path: readonly string[],
  write: (list: JsonValue[]) => JsonValue[],
): Edit {
  return (content) => writeAt(path, write(readList(content, path)))(content);
}

/** Its place changed with the row beside it. */
export function swapRows(path: readonly string[], from: number, to: number): Edit {
  return writeList(path, (list) => {
    const [row, other] = [list[from], list[to]];
    return row === undefined || other === undefined ? list : list.with(from, other).with(to, row);
  });
}

/** Puts what's live back at each of `paths`, where someone else changed it too. */
export function takeTheirs(live: JsonObject, paths: readonly string[][]): Edit {
  return (content) =>
    paths.reduce((current, path) => {
      const theirs = readAt(live, toLivePath({ content: current, live, path }));
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A value inside JSON is JSON.
      return (theirs === undefined ? removeAt(path) : writeAt(path, theirs as JsonValue))(current);
    }, content);
}
