import { found, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { getSiteProduct, listSiteNews, listSiteProducts, searchSite } from "./site-content";

async function releaseFixture(productId: string, { name, days }: { days: number; name: string }) {
  return prisma.orm.public.ProductRelease.create({
    model: "test",
    name,
    normalizedName: name.toLowerCase(),
    productId,
    promptVersion: "test",
    releasedAt: new Date(Date.now() + days * MS_PER_DAY),
    runId: "test",
    slug: name.toLowerCase().replaceAll(" ", "-"),
  });
}

describe("what a company's site shows", () => {
  it("names what people learn to do with a product, and only what's out already", async () => {
    const { organization, problem, product } = await brandSiteFixture();
    const organizationId = organization.id;

    await Promise.all([
      releaseFixture(product.id, { days: -2, name: "Spring" }),
      releaseFixture(product.id, { days: 30, name: "Summer" }),
    ]);

    await expect(
      getSiteProduct({ language: "en", organizationId, productSlug: product.slug }),
    ).resolves.toMatchObject({
      name: product.name,
      releases: [{ name: "Spring" }],
      uses: [{ id: problem.id, lessons: 2, title: problem.title }],
    });

    await expect(listSiteNews({ organizationId })).resolves.toMatchObject([{ name: "Spring" }]);
  });

  it("drops a product and its news once the company takes it out", async () => {
    const { organization, product } = await brandSiteFixture();
    const organizationId = organization.id;

    await releaseFixture(product.id, { days: -2, name: "Spring" });

    await found(
      prisma.orm.public.Product.where({ id: product.id }).updateAll({ archivedAt: new Date() }),
    );

    await expect(listSiteProducts({ language: "en", organizationId })).resolves.toStrictEqual([]);
    await expect(listSiteNews({ organizationId })).resolves.toStrictEqual([]);

    await expect(
      getSiteProduct({ language: "en", organizationId, productSlug: product.slug }),
    ).resolves.toBeNull();
  });

  it("lists a large catalog whole, in the page's order, so its newest product is never lost", async () => {
    const { organization, page, product } = await brandSiteFixture();
    const organizationId = organization.id;
    const place = { language: "en", organizationId };

    const added = await prisma.orm.public.Product.createAll(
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
    );

    const newest = added.at(-1);

    await found(
      prisma.orm.public.BrandPage.where({ id: page.id }).updateAll({
        productLines: [{ line: "Out this week.", productId: newest?.id ?? "" }],
      }),
    );

    const listed = await listSiteProducts(place);

    expect(listed).toHaveLength(121);
    expect(listed[0]).toMatchObject({ id: newest?.id, line: "Out this week." });
    expect(listed[1]).toMatchObject({ id: product.id, line: null });

    await expect(searchSite({ ...place, query: "item 118" })).resolves.toMatchObject({
      products: [{ name: "Item 118" }],
    });
  });

  it("finds a company's own things by name, and never another company's", async () => {
    const [mine, other] = await Promise.all([
      brandSiteFixture({ name: "Halden Lamps" }),
      brandSiteFixture({ name: "Fjord Lamps" }),
    ]);

    const [lesson] = mine.answer.lessons;

    const search = (query: string) =>
      searchSite({ language: "en", organizationId: mine.organization.id, query });

    await expect(search("LAMPS")).resolves.toMatchObject({ products: [{ id: mine.product.id }] });

    await expect(search("invoices")).resolves.toMatchObject({
      problems: [{ id: mine.problem.id }],
    });

    const lessons = await search(lesson?.lesson.title ?? "");

    expect(lessons.lessons.map((match) => match.id)).toContain(lesson?.lesson.id);

    expect(lessons.lessons.map((match) => match.id)).not.toContain(
      other.answer.lessons[0]?.lesson.id,
    );

    await expect(search("fjord")).resolves.toStrictEqual({
      lessons: [],
      problems: [],
      products: [],
    });
  });
});
