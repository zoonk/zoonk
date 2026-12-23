import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isPartId, isPartReference } from "../../library/activities/part-references";

type Entry = JsonObject[string];
type Value = Entry | undefined;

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

type Row = JsonObject & { id: string };

/** The rows of a list by id, or null when any lacks one, so only its place tells it apart. */
function rowsById(list: readonly Value[]): Map<string, Row> | null {
  const rows = list.filter(
    (entry): entry is Row => isJsonObject(entry) && typeof entry.id === "string",
  );

  const byId = new Map(rows.map((row) => [row.id, row]));
  return byId.size === list.length ? byId : null;
}

const MARKS = ["isCorrect", "isStrong"];

/** Which rows someone picks to be right. Another one is a change of the list, not of two rows. */
function marksOf(list: readonly Value[]): string {
  return JSON.stringify(
    list.flatMap((entry, index) =>
      isJsonObject(entry) && MARKS.some((mark) => entry[mark] === true) ? [entry.id ?? index] : [],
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

  if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(was)) {
    return mergeLists({ mine, path, theirs, was });
  }

  return { conflicts: [path], content: mine };
}

type Lists = Record<"mine" | "theirs" | "was", Entry[]> & { path: string[] };

function join(rows: readonly Merged<Value>[]): Merged<Value> {
  return {
    conflicts: rows.flatMap(({ conflicts }) => conflicts),
    content: rows.flatMap(({ content }) => (content === undefined ? [] : [content])),
  };
}

function mergeLists(lists: Lists): Merged<Value> {
  const { mine, path, theirs, was } = lists;
  const [base, my, their] = [was, mine, theirs].map((list) => rowsById(list));
  const marks = [was, mine, theirs].map((list) => marksOf(list));

  // Joined row by row, two people picking another right answer would leave two right ones.
  if (marks[0] !== marks[1] && marks[0] !== marks[2] && marks[1] !== marks[2]) {
    return { conflicts: [path], content: mine };
  }

  return base && my && their ? mergeRows({ base, my, path, their }) : mergePlaces(lists);
}

/** Each row stays itself wherever someone moved it, and one person's rows are the list. */
function mergeRows({
  base,
  my,
  path,
  their,
}: Record<"base" | "my" | "their", ReadonlyMap<string, Row>> & { path: string[] }): Merged<Value> {
  const [was, is, now] = [base, my, their].map((rows) => [...rows.keys()].join("\n"));
  const [lead, other] = is === was ? [their, my] : [my, their];

  const isBothMoved = is !== was && now !== was && is !== now;

  // Someone else wrote in a row that's gone from the list.
  const isLost = [...base].some(([id, row]) => !lead.has(id) && !isSame(other.get(id), row));

  if (isBothMoved || (isLost && is !== now)) {
    return { conflicts: [path], content: [...my.values()] };
  }

  return join(
    [...lead].map(([id, row], index) =>
      base.has(id) || is === now
        ? mergeValue({
            mine: my.get(id),
            path: [...path, String(index)],
            theirs: their.get(id),
            was: base.get(id),
          })
        : { conflicts: [], content: row },
    ),
  );
}

/** Where the texts of `left` aren't those of `right`. */
function listDifferences(left: Value, right: Value, path: string[]): string[][] {
  if (isSame(left, right)) {
    return [];
  }

  return isJsonObject(left) && isJsonObject(right)
    ? [...new Set([...Object.keys(left), ...Object.keys(right)])].flatMap((key) =>
        listDifferences(left[key], right[key], [...path, key]),
      )
    : [path];
}

/**
 * A row without an id that both changed can be another row by now, one of them deleted or moved, so
 * nothing of theirs goes into mine.
 */
function mergePlaces({ mine, path, theirs, was }: Lists): Merged<Value> {
  if (mine.length !== was.length || theirs.length !== was.length) {
    return { conflicts: [path], content: mine };
  }

  return join(
    mine.map((row, index) => {
      const [now, before] = [theirs[index], was[index]];

      if (isSame(row, before) || isSame(row, now)) {
        return { conflicts: [], content: now };
      }

      return { conflicts: listDifferences(now, before, [...path, String(index)]), content: row };
    }),
  );
}

type Text = { path: string[]; text: string };

function listTexts(value: Value, path: string[] = []): Text[] {
  if (typeof value === "string") {
    return [{ path, text: value }];
  }

  return typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, entry]) => listTexts(entry, [...path, key]))
    : [];
}

function listPartIds(texts: readonly Text[]): ReadonlySet<string> {
  return new Set(texts.filter(({ path }) => isPartId(path)).map(({ text }) => text));
}

/** Where `content` names a part it no longer has, such as the step with the mistake. */
function findLost(content: JsonObject, was: JsonObject): string[][] {
  const texts = listTexts(content);
  const [left, had] = [listPartIds(texts), listPartIds(listTexts(was))];

  return texts.flatMap(({ path, text }) =>
    isPartReference(path) && had.has(text) && !left.has(text) ? [path] : [],
  );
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

  if (!isJsonObject(content)) {
    return { conflicts, content: mine };
  }

  const isMixed = !isSame(content, mine) && !isSame(content, theirs);
  return { conflicts: [...conflicts, ...(isMixed ? findLost(content, was) : [])], content };
}
