import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { brandTopicFixture, productUseFixture } from "@zoonk/testing/fixtures/products";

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
        kind: "idea",
        language: "en",
        line: `${title}, in one line.`,
        plan: ["Start", "Finish"].map((lesson) => ({ does: null, title: lesson })),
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

  const [chase, remind] = await Promise.all([
    productUseFixture({ productId, title: "Chase late payers", topicId: first.id }),
    productUseFixture({ position: 1, productId, title: "Send reminders" }),
  ]);

  return {
    courses: { hidden, last, lead, other },
    topics: { first, second },
    uses: { first: chase, second: remind },
  };
}
