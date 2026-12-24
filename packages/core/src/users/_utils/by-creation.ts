import { type Filter } from "@zoonk/db";

type CreatedRow = Pick<Parameters<Filter<"Goal">>[0], "createdAt" | "id">;

/** Oldest first, for any model that keeps when its rows were made. */
export const byCreation = [
  (row: CreatedRow) => row.createdAt.asc(),
  (row: CreatedRow) => row.id.asc(),
];
