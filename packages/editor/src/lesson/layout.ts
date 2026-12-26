import { MAX_SCREEN_TEXT } from "@zoonk/core/content-fixes/handlers/lesson-screens/limits";
import { type JsonObject } from "@zoonk/utils/json";
import { type Edit, readAt, readText, removeAt, writeAt } from "./content-paths";

/** What a line is for, which an empty one says in its place. */
export type Hint =
  | "accepted"
  | "answer"
  | "buddyAnswer"
  | "card"
  | "cardReason"
  | "context"
  | "correction"
  | "criterion"
  | "errorReason"
  | "example"
  | "explain"
  | "firstHint"
  | "group"
  | "groupRule"
  | "keyPoint"
  | "modelAnswer"
  | "problem"
  | "prompt"
  | "question"
  | "reason"
  | "result"
  | "reveal"
  | "statement"
  | "step"
  | "stepReason"
  | "takeaway"
  | "title"
  | "wrongReason";

export type Line = {
  hint: Hint;
  /** Nothing to say there, so nobody is asked, and it goes when the screen is sent. */
  isHidden?: boolean;
  /** Leaving it empty takes it off the screen. */
  isOptional: boolean;
  path: string[];
  role: "answer" | "note" | "text" | "title";
  text: string;
  /** What an empty optional line leaves behind: nothing, or null where the format wants the field. */
  whenEmpty?: null;
};

export type AddWords =
  | "accepted"
  | "answer"
  | "card"
  | "group"
  | "hint"
  | "keyPoint"
  | "pair"
  | "step"
  | "takeaway";

export type Row = {
  /** The cards of a group. */
  inner?: Rows;
  /** Null for one without an id of its own, which only its place tells apart. */
  id: string | null;
  lines: Line[];
  /** Which answer is right, or which step holds the mistake. */
  mark?: { isOn: boolean; of: "mistake" | "right"; toggle: Edit };
  move?: { down: Edit | null; up: Edit | null };
  /** Null while the screen needs every row it has. */
  remove: Edit | null;
};

export type Rows = {
  add: { apply: Edit; words: AddWords } | null;
  isNumbered: boolean;
  key: string;
  /** Someone picks one of its rows, or several. */
  marks: "many" | "none" | "one";
  rows: Row[];
};

export type Block = { kind: "line"; line: Line } | ({ kind: "rows" } & Rows);

function linesOf(rows: Rows): Line[] {
  return rows.rows.flatMap((row) => [...row.lines, ...(row.inner ? linesOf(row.inner) : [])]);
}

export function listLines(blocks: readonly Block[]): Line[] {
  return blocks.flatMap((block) => (block.kind === "line" ? [block.line] : linesOf(block)));
}

/** What someone else changed too that no line shows, such as which rows there are. */
export function findUntold(blocks: readonly Block[], conflicts: readonly string[][]): string[][] {
  const told = new Set(listLines(blocks).map(({ path }) => path.join("\n")));
  return conflicts.filter((path) => !told.has(path.join("\n")));
}

export function isBlank({ text }: Pick<Line, "text">): boolean {
  return text.trim() === "";
}

/**
 * An optional line that's neither live nor in what this person wrote, so it's left out. One they just
 * emptied stays, since they may be writing it again. A new screen shows its title's place, and most
 * questions need nothing said before them.
 */
export function isAbsent(block: Block, live: JsonObject | null): boolean {
  if (block.kind !== "line" || !block.line.isOptional || !isBlank(block.line)) {
    return false;
  }

  return live ? readText(live, block.line.path).trim() === "" : block.line.hint === "context";
}

/** What still keeps a screen or a question from going live; null when nothing does. */
export type Missing = { kind: "mark" } | { kind: "long" | "text"; path: string[] };

/** Several phone screens of text, unless the screen said it already. */
export function isTooLong(text: string, was = ""): boolean {
  return text.length > MAX_SCREEN_TEXT && text !== was;
}

export function findMissing(
  blocks: readonly Block[],
  live: JsonObject | undefined = {},
): Missing | null {
  const empty = listLines(blocks).find((entry) => !entry.isOptional && isBlank(entry));

  if (empty) {
    return { kind: "text", path: empty.path };
  }

  const long = listLines(blocks).find(({ path, text }) => isTooLong(text, readText(live, path)));

  if (long) {
    return { kind: "long", path: long.path };
  }

  const isUnmarked = blocks.some(
    (block) =>
      block.kind === "rows" &&
      block.marks !== "none" &&
      !block.rows.some((row) => row.mark?.isOn === true),
  );

  return isUnmarked ? { kind: "mark" } : null;
}

/** As it's sent: no spaces around a line, and no empty ones. */
export function cleanContent(content: JsonObject, blocks: readonly Block[]): JsonObject {
  return listLines(blocks).reduce((current, entry) => {
    if (isBlank(entry)) {
      return entry.isOptional && readAt(current, entry.path) !== undefined
        ? (entry.whenEmpty === null ? writeAt(entry.path, null) : removeAt(entry.path))(current)
        : current;
    }

    return entry.text === entry.text.trim()
      ? current
      : writeAt(entry.path, entry.text.trim())(current);
  }, content);
}
