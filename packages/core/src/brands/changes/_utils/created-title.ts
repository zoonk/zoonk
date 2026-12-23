import { type StoredChange } from "../../../content-fixes/contract";

/** The name of something a change adds, which has no row to read it from until it's applied. */
export function createdTitle(changes: readonly StoredChange[]): string | null {
  const [change] = changes;

  if (change?.op !== "create") {
    return null;
  }

  if ("name" in change.row) {
    return change.row.name;
  }

  return "title" in change.row ? change.row.title : null;
}
