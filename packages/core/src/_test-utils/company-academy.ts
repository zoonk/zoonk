import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";

type AcademyRow = { hidden?: boolean; position: number; title: string; topicId: string };

/** Two topics with courses nobody has started: three on the first, one of them hidden. */
export async function companyAcademy({
  organizationId,
  productId,
}: {
  organizationId: string;
  productId: string;
}) {
  const [first, second] = await Promise.all([
    brandTopicFixture({ organizationId, position: 0, words: { en: "Freelancers" } }),
    brandTopicFixture({ organizationId, position: 1, words: { en: "Accountants" } }),
  ]);

  const add = async ({ hidden = false, position, title, topicId }: AcademyRow) => {
    const course = foundRow(
      await db
        .insert(tables.courses)
        .values({
          brandTopicId: topicId,
          description: `${title}, in one line.`,
          language: "en",
          normalizedTitle: title.toLowerCase(),
          organizationId,
          outlineStatus: "pending",
          slug: randomUUID(),
          title,
          visibility: "public",
        })
        .returning(),
    );

    await db
      .insert(tables.academyCourses)
      .values({
        courseId: course.id,
        hiddenAt: hidden ? new Date() : null,
        kind: "why",
        language: "en",
        position,
        productId,
      });

    return course;
  };

  const [lead, hidden, last, other] = await Promise.all([
    add({ position: 0, title: "Ask for a deposit", topicId: first.id }),
    add({ hidden: true, position: 1, title: "Raise your price", topicId: first.id }),
    add({ position: 2, title: "Say no kindly", topicId: first.id }),
    add({ position: 3, title: "Close the month", topicId: second.id }),
  ]);

  return { courses: { hidden, last, lead, other }, topics: { first, second } };
}
