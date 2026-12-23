import { type StoredChange } from "../../../content-fixes/contract";

/** The name of something a change adds, which has no row to read it from until it's applied. */
export function createdTitle(changes: readonly StoredChange[]): string | null {
  const [change] = changes;

  if (change?.op !== "create") {
    return null;
  }

  if ("question" in change.row) {
    return change.row.question;
  }

  return "name" in change.row ? change.row.name : change.row.title;
}
