import { db, eq, foundRow, tables } from "@zoonk/db";
import { productReleaseFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { daysAgo } from "../../_test-utils/days-ago";
import { academyCompany } from "../problems/_test-utils/academy-course";
import { getBrandProduct } from "./get-brand-product";

const language = "en";

describe(getBrandProduct, () => {
  it("shows what's out already, under what the product is", async () => {
    const { brandSlug, organizationId, product } = await academyCompany();

    await Promise.all([
      productReleaseFixture({ name: "Spring", productId: product.id, releasedAt: daysAgo(2) }),
      productReleaseFixture({ name: "Next", productId: product.id, releasedAt: daysAgo(-9) }),
    ]);

    await expect(
      getBrandProduct({ brandSlug, language, productSlug: product.slug }),
    ).resolves.toMatchObject({
      brand: { id: organizationId, isClaimed: true },
      line: "Sends an invoice in a minute.",
      updates: [{ courseId: null, courseSlug: null, title: expect.stringContaining("Spring") }],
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
