/** The first edition is the course in the language it was made in, which every other language follows. */
export const EDITIONS_IN_ORDER = {
  orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
};

/** As its documents say them. */
export const POINTS_IN_ORDER = [
  { sourceId: "asc" as const },
  { page: "asc" as const },
  ...EDITIONS_IN_ORDER.orderBy,
];
