import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";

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

  const add = async (
    lesson: Pick<
      Parameters<typeof pageCourseFixture>[0],
      "hiddenAt" | "lessons" | "position" | "title" | "topicId"
    >,
  ) => {
    const { course } = await pageCourseFixture({
      ...lesson,
      kind: "why",
      organizationId,
      productId,
    });

    return course;
  };

  const [lead, hidden, last, other, outline] = await Promise.all([
    add({ position: 0, title: "Ask for a deposit", topicId: first.id }),
    add({ hiddenAt: new Date(), position: 1, title: "Raise your price", topicId: first.id }),
    add({ position: 2, title: "Say no kindly", topicId: first.id }),
    add({ position: 3, title: "Close the month", topicId: second.id }),
    add({ lessons: 2, position: null, title: "Chase a late payer", topicId: null }),
  ]);

  return { courses: { hidden, last, lead, other, outline }, topics: { first, second } };
}
