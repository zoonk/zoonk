import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  brandTopicFixture,
  productFixture,
  productReleaseFixture,
  productUseFixture,
} from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { daysAgo } from "../../_test-utils/days-ago";
import { academyCompany, academyCourseFixture } from "../problems/_test-utils/academy-course";
import { getBrandProduct } from "./get-brand-product";

const language = "en";

describe(getBrandProduct, () => {
  it("shows what people do with a product beside the courses about it on that topic", async () => {
    const { brandSlug, course, organizationId, product } = await academyCompany();

    const [topic, other] = await Promise.all([
      brandTopicFixture({ organizationId, words: { en: "Repairs" } }),
      productFixture({ name: "Halden Pump", organizationId }),
    ]);

    const place = { organizationId, productId: product.id };

    const [guide] = await Promise.all([
      academyCourseFixture({ ...place, kind: "howTo", title: "Set it up", topicId: topic.id }),
      academyCourseFixture({
        organizationId,
        productId: other.id,
        title: "Another product's",
        topicId: topic.id,
      }),
      db
        .update(tables.courses)
        .set({ brandTopicId: topic.id })
        .where(eq(tables.courses.id, course.id)),
      db
        .update(tables.productWords)
        .set({ about: "It keeps the chain quiet." })
        .where(eq(tables.productWords.productId, product.id)),
      productUseFixture({ position: 1, productId: product.id, title: "Ride quietly" }),
      productUseFixture({
        line: "Before it skips.",
        productId: product.id,
        title: "Fix a chain",
        topicId: topic.id,
      }),
      productReleaseFixture({ name: "Spring", productId: product.id, releasedAt: daysAgo(2) }),
      productReleaseFixture({ name: "Next", productId: product.id, releasedAt: daysAgo(-9) }),
    ]);

    await expect(
      getBrandProduct({ brandSlug, language, productSlug: product.slug }),
    ).resolves.toMatchObject({
      about: "It keeps the chain quiet.",
      brand: { id: organizationId, isClaimed: true },
      courses: [{ id: course.id }, { id: guide.id }],
      howTo: [guide.id],
      line: "Sends an invoice in a minute.",
      updates: [{ courseId: null, courseSlug: null, title: expect.stringContaining("Spring") }],
      uses: [
        { courseIds: [course.id], line: "Before it skips.", title: "Fix a chain" },
        { courseIds: [], line: null, title: "Ride quietly" },
      ],
      website: product.website,
    });
  });

  it("is found only while its brand and the product itself are", async () => {
    const [shown, hidden] = await Promise.all([
      academyCompany(),
      academyCompany({ site: { state: "draft" } }),
    ]);

    const read = async ({ brandSlug, product }: typeof shown) =>
      getBrandProduct({ brandSlug, language, productSlug: product.slug });

    await expect(read(hidden)).resolves.toBeNull();
    await expect(read(shown)).resolves.not.toBeNull();

    foundRow(
      await db
        .update(tables.products)
        .set({ archivedAt: new Date() })
        .where(eq(tables.products.id, shown.product.id))
        .returning(),
    );

    await expect(read(shown)).resolves.toBeNull();
  });
});
