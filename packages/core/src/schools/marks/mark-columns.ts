import { type Assignment } from "@zoonk/db";
import { type ColumnKind } from "./cell";
import { toColumnKind } from "./read-work-says";

const HOMEWORK = "homework:";

/** Every piece of work a class is given counts in its homework, but for what has a column of its own. */
export const HOMEWORK_KINDS = ["file", "lesson", "practice", "readAloud", "writing"] as const;

export type BookColumn = {
  assignmentId: string | null;
  classSubjectId: string;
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

export function isHomework({ key }: Pick<KeyedColumn, "key">): boolean {
  return key.startsWith(HOMEWORK);
}

/** A column made from a piece of work goes by its id. Any other the teacher named. */
export function isByHand({ assignmentId, key }: KeyedColumn): boolean {
  return !isHomework({ key }) && key !== assignmentId;
}

export function getKind({
  assignment,
  ...column
}: KeyedColumn & { assignment: Pick<Assignment, "kind"> | null }): ColumnKind {
  if (isHomework(column)) {
    return "homework";
  }

  const kind = assignment && !isByHand(column) ? toColumnKind(assignment) : null;
  return kind ?? "byHand";
}

export function toBookColumn(
  column: KeyedColumn & Omit<BookColumn, "kind"> & { assignment: Pick<Assignment, "kind"> | null },
): BookColumn {
  return {
    assignmentId: column.assignmentId,
    classSubjectId: column.classSubjectId,
    id: column.id,
    isRecovery: column.isRecovery,
    kind: getKind(column),
    termKey: column.termKey,
    title: column.title,
    weight: column.weight,
  };
}
