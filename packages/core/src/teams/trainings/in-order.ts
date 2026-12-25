import { asc, type tables } from "@zoonk/db";

/** The first edition is the course in the language it was made in, which every other language follows. */
export const EDITIONS_IN_ORDER = {
  orderBy: (row: Pick<typeof tables.teamsEditions, "createdAt" | "id">) => [
    asc(row.createdAt),
    asc(row.id),
  ],
};

/** As its documents say them. */
export const POINTS_IN_ORDER = (
  row: Pick<typeof tables.teamsPoints, "createdAt" | "id" | "page" | "sourceId">,
) => [asc(row.sourceId), asc(row.page), asc(row.createdAt), asc(row.id)];
