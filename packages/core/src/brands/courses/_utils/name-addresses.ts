import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../../library/_utils/available-course-slug";
import { getCourseSlugForTitle } from "../../../library/courses/course-slug";

/**
 * A course's address and its lessons', from the names they go live with: until then nobody has any
 * of them, and a team renames a course our AI suggested, or says it in another language.
 */
export async function nameAddresses(
  tx: TransactionClient,
  { courseId, organizationId }: { courseId: string; organizationId: string },
): Promise<void> {
  const { language, slug, title } = foundRow(
    await tx.query.courses.findFirst({ where: { id: courseId } }),
  );

  if (!slug.startsWith(getCourseSlugForTitle({ language, title }))) {
    await tx
      .update(tables.courses)
      .set({
        slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      })
      .where(eq(tables.courses.id, courseId));
  }

  const lessons = await tx.query.lessons.findMany({
    columns: { homeChapterId: true, id: true, slug: true, title: true },
    where: { homeChapter: { homeCourseId: courseId } },
  });

  const taken = Map.groupBy(lessons, ({ homeChapterId }) => homeChapterId);

  for (const lesson of lessons) {
    const base = toSlug(lesson.title) || "lesson";

    if (!lesson.slug.startsWith(base)) {
      const beside = taken.get(lesson.homeChapterId) ?? [];
      lesson.slug = pickAvailableSlug({ base, taken: beside.map((other) => other.slug) });

      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await tx
        .update(tables.lessons)
        .set({ slug: lesson.slug })
        .where(eq(tables.lessons.id, lesson.id));
    }
  }
}
