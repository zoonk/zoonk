import { type Filter } from "@zoonk/db";

/** A translation stands where its original does and leaves with it, once it's published too. */
function standing(hiddenAt: { isNotNull: true } | { isNull: true }) {
  const kept = { archivedAt: { isNull: true } } as const;

  const place = {
    course: kept,
    hiddenAt,
    kind: { isNotNull: true },
    position: { isNotNull: true },
    product: kept,
  } satisfies Filter<"academyCourses">;

  return {
    OR: [{ originalId: { isNull: true }, ...place }, { original: place }],
    course: kept,
    position: { isNotNull: true },
  } satisfies Filter<"academyCourses">;
}

export const LISTED_COURSE = standing({ isNull: true });

export const HIDDEN_COURSE = standing({ isNotNull: true });
