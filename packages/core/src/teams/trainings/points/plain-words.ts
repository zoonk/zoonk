import { type JsonObject, isJsonObject } from "@zoonk/utils/json";

/** What only a machine reads: a drawing's request, the name of a tool, a key that ties two parts. */
const MACHINE_KEYS = new Set(["groupId", "icon", "id", "kind", "template", "url", "variant"]);

/** A question before its answers, and what's right before why. */
const KEY_ORDER = ["title", "context", "problem", "prompt", "question", "text"];

function rankKey(key: string): number {
  const rank = KEY_ORDER.indexOf(key);
  return rank === -1 ? KEY_ORDER.length : rank;
}

function listLines(value: unknown, groups: ReadonlyMap<string, string>): string[] {
  if (typeof value === "string") {
    return [value.replaceAll(/\*\*?(?=\S)(?<words>.+?)(?<=\S)\*\*?/gu, "$<words>")];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => listLines(entry, groups));
  }

  return isJsonObject(value) ? listObjectLines(value, groups) : [];
}

function listObjectLines(value: JsonObject, groups: ReadonlyMap<string, string>): string[] {
  const { groupId, isCorrect, isTrue } = value;
  const isRight = isCorrect ?? isTrue;

  const [first = "", ...rest] = Object.entries(value)
    .filter(([key]) => !MACHINE_KEYS.has(key))
    .toSorted(([one], [other]) => rankKey(one) - rankKey(other))
    .flatMap(([key, entry]) =>
      listLines(key === "image" && isJsonObject(entry) ? entry.alt : entry, groups),
    );

  const group = typeof groupId === "string" ? groups.get(groupId) : undefined;
  const line = group ? `${first} → ${group}` : first;

  return [typeof isRight === "boolean" ? `${isRight ? "✓" : "✗"} ${line}` : line, ...rest].filter(
    Boolean,
  );
}

/** The groups cards are sorted into, by the key each card carries. */
function findGroups(value: unknown): [string, string][] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => findGroups(entry));
  }

  if (!isJsonObject(value)) {
    return [];
  }

  const { id, label } = value;

  return [
    ...(typeof id === "string" && typeof label === "string"
      ? [[id, label] as [string, string]]
      : []),
    ...Object.values(value).flatMap((entry) => findGroups(entry)),
  ];
}

/** A screen's words as somebody meets them, with `✓` before a right answer and `✗` before a wrong one. */
export function toPlainWords(content: unknown): string {
  return listLines(content, new Map(findGroups(content))).join("\n");
}
