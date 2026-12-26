import { type Assignment, type Filter } from "@zoonk/db";
import { type ColumnKind } from "./cell";
import { toColumnKind } from "./read-work-says";

const HOMEWORK = "homework:";
const LINE = /^(?<kind>habit|skill):(?<termKey>[^:]*):(?<what>.+)$/u;

/** Every piece of work a class is given counts in its homework, but for what has a column of its own. */
export const HOMEWORK_KINDS = ["file", "lesson", "practice", "readAloud", "writing"] as const;

export type BookColumn = {
  assignmentId: string | null;
  classSubjectId: string;
  /** The grades its official skill is of. Null for a column that isn't a skill's. */
  gradeKeys: readonly string[] | null;
  id: string;
  isRecovery: boolean;
  kind: ColumnKind;
  termKey: string;
  title: string;
  weight: number;
};

type KeyedColumn = { assignmentId: string | null; key: string };

/** The key of a term's one column that counts every piece of work done. */
export function toHomeworkKey(termKey: string): string {
  return `${HOMEWORK}${termKey}`;
}

/** The key of a skill's or a habit's column in a term. The same one in another term differs only by it. */
export function toLineColumnKey({
  kind,
  termKey,
  what,
}: {
  kind: "habit" | "skill";
  termKey: string;
  /** The official item's id, or the habit's own name. */
  what: string;
}): string {
  return `${kind}:${termKey}:${what.toLowerCase()}`;
}

/** The same for a query. */
export const HABIT_COLUMN = { key: { like: "habit:%" } } satisfies Filter<"markColumns">;

export function isHabit({ key }: Pick<KeyedColumn, "key">): boolean {
  return LINE.exec(key)?.groups?.kind === "habit";
}

/** What puts a skill's or a habit's levels on one line of a report, a term beside another. */
export function toLine({ key }: Pick<KeyedColumn, "key">): string | null {
  const found = LINE.exec(key)?.groups;
  return found ? `${found.kind}:${found.what}` : null;
}

/** The official skill a column is for. Null for any other column. */
export function toSkillItemId({ key }: Pick<KeyedColumn, "key">): string | null {
  const found = LINE.exec(key)?.groups;
  return found?.kind === "skill" ? (found.what ?? null) : null;
}

export function isHomework({ key }: Pick<KeyedColumn, "key">): boolean {
  return key.startsWith(HOMEWORK);
}

/** A column made from a piece of work goes by its id. Any other the teacher named. */
export function isByHand({ assignmentId, key }: KeyedColumn): boolean {
  return !isHomework({ key }) && key !== assignmentId;
}

export function getKind(
  column: KeyedColumn & { assignment: Pick<Assignment, "kind"> | null },
): ColumnKind {
  if (isHomework(column)) {
    return "homework";
  }

  const line = LINE.exec(column.key)?.groups?.kind;

  if (line === "habit" || line === "skill") {
    return line;
  }

  const kind = column.assignment && !isByHand(column) ? toColumnKind(column.assignment) : null;
  return kind ?? "byHand";
}

export function toBookColumn(
  column: KeyedColumn & Omit<BookColumn, "kind"> & { assignment: Pick<Assignment, "kind"> | null },
): BookColumn {
  return {
    assignmentId: column.assignmentId,
    classSubjectId: column.classSubjectId,
    gradeKeys: column.gradeKeys,
    id: column.id,
    isRecovery: column.isRecovery,
    kind: getKind(column),
    termKey: column.termKey,
    title: column.title,
    weight: column.weight,
  };
}
