import { db, eq, foundRow, tables } from "@zoonk/db";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";

/** A lesson on a company's page, as a visitor finds it. */
export async function pageLesson({
  organizationId,
  title = "Send your first invoice",
}: {
  organizationId: string;
  title?: string;
}) {
  const [{ course, lessons }, product] = await Promise.all([
    companyCourseFixture({ lessons: 1, organizationId, title }),
    db.query.products.findFirst({ where: { organizationId } }).then(foundRow),
  ]);

  const { lesson: made } = foundRow(lessons[0]);

  const [lesson, steps] = await Promise.all([
    db
      .update(tables.lessons)
      .set({ title })
      .where(eq(tables.lessons.id, made.id))
      .returning()
      .then(foundRow),
    db.query.steps.findMany({ orderBy: { position: "asc" }, where: { lessonId: made.id } }),
    db
      .insert(tables.academyCourses)
      .values({
        courseId: course.id,
        kind: "howTo",
        language: course.language,
        line: title,
        plan: [],
        position: 0,
        productId: product.id,
      }),
  ]);

  return { course, lesson, steps };
}

/** Someone who agreed that the company sees their progress, or only follows it (`agreed: false`). */
export async function agreeWith({
  agreed = true,
  organizationId,
  userId,
}: {
  agreed?: boolean;
  organizationId: string;
  userId: string;
}) {
  const now = new Date();

  await db
    .insert(tables.brandPeople)
    .values({
      consentedAt: agreed ? now : null,
      followAgreedAt: agreed ? null : now,
      organizationId,
      userId,
    });
}
