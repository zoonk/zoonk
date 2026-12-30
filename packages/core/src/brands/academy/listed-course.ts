import { type Filter } from "@zoonk/db";

/** A translation stands where its original does, and leaves with it. */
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
  } satisfies Filter<"academyCourses">;
}

/** A course on the company's page now, which anyone can open. */
export const LISTED_COURSE = standing({ isNull: true });

/** One the company took off its page, which goes back to its place when it's shown again. */
export const HIDDEN_COURSE = standing({ isNotNull: true });
