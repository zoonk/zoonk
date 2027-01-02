import { WORKS_THERE } from "./find-by-name";

/** A team's people by name, and whoever leads it before them. */
export const LEADS_FIRST = {
  // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
  orderBy: { leads: "desc", person: { name: "asc" }, personId: "asc" },
  where: { person: WORKS_THERE },
  with: { person: { columns: { id: true, name: true } } },
} as const;
