import { type Filter } from "@zoonk/db";

const PLACED = {
  hiddenAt: { isNull: true },
  kind: { isNotNull: true },
  position: { isNotNull: true },
  product: { archivedAt: { isNull: true } },
  shelfId: { isNotNull: true },
} satisfies Filter<"academyCourses">;

/**
 * A course on the company's page now, which anyone new can start. A translation stands where its
 * original does.
 */
export const LISTED_COURSE = {
  OR: [{ originalId: { isNull: true }, ...PLACED }, { original: PLACED }],
  course: { archivedAt: { isNull: true } },
} satisfies Filter<"academyCourses">;
