import { type Filter, asc, type tables } from "@zoonk/db";

/** A page's topics in its order, each with its names and the titles of its courses that `where` picks. */
export const topicsWithCourses = (where: Filter<"courses">) =>
  ({
    orderBy: (row: typeof tables.brandTopics) => [asc(row.position), asc(row.id)],
    with: { courses: { columns: { title: true }, orderBy: { id: "asc" }, where }, words: true },
  }) as const;
