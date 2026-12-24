import { and, sql } from "@zoonk/db";
import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { z } from "zod";
import { collectionHandler } from "./collection-handler";

const categoriesSchema = z
  .array(z.enum(COURSE_CATEGORIES))
  .refine((categories) => new Set(categories).size === categories.length, {
    error: "Each category appears once.",
  })
  .transform((categories) => categories.toSorted());

export const courseCategories = collectionHandler({
  load: async (db, id) => {
    const row = await db.orm.public.Course.where({ id })
      .select("userId", "visibility")
      .include("categories", (categories) => categories.select("category"))
      .first();

    return (
      row && {
        before: row.categories.map((category) => category.category).toSorted(),
        problem:
          row.userId || row.visibility !== "public"
            ? "Only a public course with no owner is in the catalog."
            : undefined,
        roots: {},
        unit: { id, kind: "course" },
      }
    );
  },
  model: "Course",
  op: "setCategories",
  rules: `{ setCategories: [category, ...] } files a public course in the catalog under these categories: ${COURSE_CATEGORIES.join(", ")}. A course left with none is filed again by the course details writer.`,
  schema: categoriesSchema,
  table: sql`courses`,
  write: async (tx, id, after) => {
    const categories = categoriesSchema.parse(after);

    await tx.orm.public.CourseCategory.where((row) =>
      and(row.category.notIn(categories), row.courseId.eq(id)),
    ).deleteAndCount();

    await tx.orm.public.CourseCategory.createAndCount(
      categories.map((category) => ({ category, courseId: id })),
      { onConflict: "skip" },
    );
  },
});
