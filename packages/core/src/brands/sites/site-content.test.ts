import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productWordsFixture } from "@zoonk/testing/fixtures/products";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { getSiteProduct, listSiteProducts } from "./site-content";

async function releaseFixture(productId: string, { name, days }: { days: number; name: string }) {
  return db
    .insert(tables.productReleases)
    .values({
      model: "test",
      name,
      normalizedName: name.toLowerCase(),
      productId,
      promptVersion: "test",
      releasedAt: new Date(Date.now() + days * MS_PER_DAY),
      runId: "test",
      slug: name.toLowerCase().replaceAll(" ", "-"),
    })
    .returning()
    .then(foundRow);
}

describe("what a company's site shows", () => {
  it("shows only the news of a product that's out already", async () => {
    const { organization, product } = await brandSiteFixture();
    const organizationId = organization.id;

    await Promise.all([
      releaseFixture(product.id, { days: -2, name: "Spring" }),
      releaseFixture(product.id, { days: 30, name: "Summer" }),
    ]);

    await expect(
      getSiteProduct({ language: "en", organizationId, productSlug: product.slug }),
    ).resolves.toMatchObject({ name: product.name, updates: [{ title: "Spring" }] });
  });

  it("drops a product and its news once the company takes it out", async () => {
    const { organization, product } = await brandSiteFixture();
    const organizationId = organization.id;

    await releaseFixture(product.id, { days: -2, name: "Spring" });

    await db
      .update(tables.products)
      .set({ archivedAt: new Date() })
      .where(eq(tables.products.id, product.id));

    await expect(listSiteProducts({ language: "en", organizationId })).resolves.toStrictEqual([]);

    await expect(
      getSiteProduct({ language: "en", organizationId, productSlug: product.slug }),
    ).resolves.toBeNull();
  });

  it("lists a large catalog whole, in the page's order, so its newest product is never lost", async () => {
    const { organization, product } = await brandSiteFixture();
    const organizationId = organization.id;
    const place = { language: "en", organizationId };

    const added = await db
      .insert(tables.products)
      .values(
        Array.from({ length: 120 }, (_, index) => ({
          createdAt: new Date(Date.now() + index),
          description: "One of many.",
          model: "test",
          name: `Item ${index}`,
          normalizedName: `item ${index}`,
          organizationId,
          promptVersion: "test",
          runId: "test",
          slug: `item-${index}`,
          website: "https://example.com",
        })),
      )
      .returning();

    const newest = added.at(-1);

    await Promise.all([
      db
        .update(tables.products)
        .set({ position: 0 })
        .where(eq(tables.products.id, newest?.id ?? "")),
      productWordsFixture({ line: "Out this week.", productId: newest?.id ?? "" }),
    ]);

    const listed = await listSiteProducts(place);

    expect(listed).toHaveLength(121);
    expect(listed[0]).toMatchObject({ id: newest?.id, line: "Out this week." });
    expect(listed[1]).toMatchObject({ id: product.id });
  });
});
