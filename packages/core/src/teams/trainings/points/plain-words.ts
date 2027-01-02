import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { drawnExplanationSchema } from "../../../library/drawings/drawn-contract";
import { linesOfDrawn } from "../../../library/drawings/words-of-drawn";

const MACHINE_KEYS = new Set([
  "drawing",
  "groupId",
  "icon",
  "id",
  "itemId",
  "kind",
  "template",
  "url",
  "variant",
]);

const KEY_ORDER = ["title", "context", "problem", "prompt", "question", "text"];

function rankKey(key: string): number {
  const rank = KEY_ORDER.indexOf(key);
  return rank === -1 ? KEY_ORDER.length : rank;
}

/** Bold is how a lesson looks, never what it says. */
export function dropMarks(words: string): string {
  return words.replaceAll(/\*\*?(?=\S)(?<words>.+?)(?<=\S)\*\*?/gu, "$<words>");
}

function listLines(value: unknown, groups: ReadonlyMap<string, string>): string[] {
  if (typeof value === "string") {
    return [dropMarks(value)];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => listLines(entry, groups));
  }

  return isJsonObject(value)
    ? (listScreenLines(value, groups) ?? listObjectLines(value, groups))
    : [];
}

/** A screen on a drawing says its words twice: in `text` for whatever reads that alone, and where each one is shown. */
function listScreenLines(screen: JsonObject, groups: ReadonlyMap<string, string>): string[] | null {
  const { drawn: shown, text: _text, title, ...rest } = screen;
  const drawn = drawnExplanationSchema.safeParse(shown);

  return drawn.success
    ? [
        ...(typeof title === "string" ? [title] : []),
        ...linesOfDrawn(drawn.data),
        ...listObjectLines(rest, groups),
      ]
        .flatMap((line) => dropMarks(line).split(/\n+/u))
        .filter(Boolean)
    : null;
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
  const line = first && group ? `${first} → ${group}` : first;

  return [typeof isRight === "boolean" ? `${isRight ? "✓" : "✗"} ${line}` : line, ...rest].filter(
    Boolean,
  );
}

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

export function toPlainWords(content: unknown): string {
  return listLines(content, new Map(findGroups(content))).join("\n");
}
