import { matching, tables } from "@zoonk/db";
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
    const row = await db.query.courses.findFirst({
      columns: { userId: true, visibility: true },
      where: { id },
      with: { categories: { columns: { category: true } } },
    });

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
  table: "courses",
  write: async (tx, id, after) => {
    const categories = categoriesSchema.parse(after);

    await tx
      .delete(tables.courseCategories)
      .where(matching.courseCategories({ category: { notIn: [...categories] }, courseId: id }));

    if (categories.length > 0) {
      await tx
        .insert(tables.courseCategories)
        .values(categories.map((category) => ({ category, courseId: id })))
        .onConflictDoNothing();
    }
  },
});
