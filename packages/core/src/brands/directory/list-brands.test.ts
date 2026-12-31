import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  brandFixture,
  productFixture,
  productWordsFixture,
} from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { listPublicBrands, searchBrands, searchBrandsAndProducts } from "./list-brands";

const language = "en";

/** A brand nobody claimed, with a course Zoonk wrote about one of its products. */
async function zoonkBrand({ name, product = "Alder Pads" }: { name?: string; product?: string }) {
  const brand = await brandFixture({
    logo: "https://brand.test/logo.png",
    name: name ?? `Alder Paper ${randomUUID()}`,
  });

  const made = await productFixture({ name: product, organizationId: brand.id });

  await courseFixture({
    isPublished: true,
    language,
    organizationId: brand.id,
    productId: made.id,
  });

  return { brand, product: made };
}

async function listed(ids: string[]) {
  const brands = await listPublicBrands({ language });
  return brands.filter(({ id }) => ids.includes(id));
}

describe(listPublicBrands, () => {
  it("lists companies that subscribe, then the ones that only claimed their page, then the rest, each by name", async () => {
    const key = randomUUID();

    const [verified, claimed, other, zoonk] = await Promise.all([
      brandSiteFixture({ name: `Zebra Cycles ${key}` }),
      brandSiteFixture({ name: `Yew Tools ${key}` }),
      brandSiteFixture({ name: `Birch Tools ${key}` }),
      zoonkBrand({ name: `Alder Paper ${key}` }),
    ]);

    await subscriptionFixture({ plan: "brand", referenceId: verified.organization.id });

    const ids = [zoonk.brand, claimed.organization, other.organization, verified.organization].map(
      ({ id }) => id,
    );

    await expect(listed(ids)).resolves.toMatchObject([
      {
        id: verified.organization.id,
        isClaimed: true,
        isVerified: true,
        line: "Sends an invoice in a minute.",
      },
      { id: other.organization.id, isClaimed: true, isVerified: false },
      { id: claimed.organization.id, isClaimed: true, isVerified: false },
      {
        color: "#ebebe9",
        id: zoonk.brand.id,
        isClaimed: false,
        isVerified: false,
        logo: zoonk.brand.logo,
      },
    ]);
  });

  it("keeps out a taken-down page, a private one and one nobody claimed without a course of ours", async () => {
    const [removed, preview, draft, empty] = await Promise.all([
      brandSiteFixture({ site: { removedAt: new Date() } }),
      brandSiteFixture({ site: { claimedAt: null } }),
      brandSiteFixture({ site: { state: "draft" } }),
      brandFixture(),
    ]);

    await Promise.all(
      [removed, draft].map(async ({ organization, product }) => {
        await subscriptionFixture({ plan: "brand", referenceId: organization.id });

        await courseFixture({
          isPublished: true,
          language,
          organizationId: organization.id,
          productId: product.id,
        });
      }),
    );

    const ids = [removed, preview, draft].map(({ organization }) => organization.id);

    await expect(listed([...ids, empty.id])).resolves.toStrictEqual([]);
  });

  it("lists a company or school someone worked or studied at, with nothing to learn on its page", async () => {
    const name = `North School ${randomUUID()}`;
    const { id, logo } = await brandFixture({ logo: "https://brand.test/school.png", name });

    await db
      .insert(tables.brandLookups)
      .values({
        finishedAt: new Date(),
        key: randomUUID(),
        organizationId: id,
        runId: randomUUID(),
      });

    await expect(listed([id])).resolves.toMatchObject([{ id, isClaimed: false, logo }]);
  });

  it("lists a brand in every language once its course is open, before the course has its details", async () => {
    const [brand, unwritten] = await Promise.all([brandFixture(), brandFixture()]);

    const [product, waiting] = await Promise.all(
      [brand, unwritten].map(({ id }) => productFixture({ organizationId: id })),
    );

    const course = { description: null, language: "de" };

    await Promise.all([
      courseFixture({
        ...course,
        isPublished: true,
        organizationId: brand.id,
        productId: product?.id,
      }),
      courseFixture({
        ...course,
        isPublished: false,
        organizationId: unwritten.id,
        productId: waiting?.id,
      }),
    ]);

    await expect(listed([brand.id, unwritten.id])).resolves.toMatchObject([
      { id: brand.id, productNames: [product?.name] },
    ]);
  });

  it("says nothing in a language the company turned off", async () => {
    const { organization } = await brandSiteFixture();

    await db
      .update(tables.brandSites)
      .set({ languages: ["pt"] })
      .where(eq(tables.brandSites.organizationId, organization.id));

    await expect(listed([organization.id])).resolves.toMatchObject([
      { line: null, products: [{ line: null }] },
    ]);
  });

  it("finds a brand by a product's name, whatever its accents", async () => {
    const key = randomUUID();
    const { brand, product } = await zoonkBrand({ product: `Café ${key}` });
    await productWordsFixture({ line: "Beans.", productId: product.id });

    const found = await searchBrands({ language, query: `cafe ${key}` });

    expect(found.map(({ id }) => id)).toStrictEqual([brand.id]);

    await expect(
      searchBrandsAndProducts({ language, limit: 5, query: `cafe ${key}` }),
    ).resolves.toMatchObject({
      brands: [],
      products: [{ brand: { slug: brand.slug }, id: product.id, line: "Beans." }],
    });
  });
});
