import { asc, type tables } from "@zoonk/db";

/** A course's subjects in the order they were saved: the first is its main one on every screen. */
export const SAVED_SUBJECTS = {
  columns: { category: true },
  orderBy: (row: typeof tables.courseCategories) => [asc(row.createdAt), asc(row.id)],
} as const;

export const MAIN_SUBJECT = { ...SAVED_SUBJECTS, limit: 1 } as const;
