const PLACED = {
  hiddenAt: null,
  kind: { not: null },
  position: { not: null },
  product: { archivedAt: null },
  shelfId: { not: null },
};

/**
 * A course on the company's page now, which anyone new can start. A translation stands where its
 * original does.
 */
export const LISTED_COURSE = {
  OR: [{ originalId: null, ...PLACED }, { original: PLACED }],
  course: { archivedAt: null },
};
