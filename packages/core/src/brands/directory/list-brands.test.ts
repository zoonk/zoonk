import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { listBrands, searchBrands } from "./list-brands";

const language = "en";

async function subscribe(organizationId: string) {
  await prisma.orm.public.Subscription.create({
    plan: "brand",
    provider: "stripe",
    referenceId: organizationId,
    status: "active",
  });
}

async function listed(ids: string[]) {
  const brands = await listBrands({ language });
  return brands.filter(({ id }) => ids.includes(id)).map(({ id }) => id);
}

describe(listBrands, () => {
  it("puts subscribed companies before brands Zoonk wrote about, and draws those without a logo", async () => {
    const [company, brand] = await Promise.all([
      brandSiteFixture({ name: `Zebra Cycles ${randomUUID()}` }),
      brandFixture({ logo: "https://brand.test/logo.png", name: `Alder Paper ${randomUUID()}` }),
    ]);

    await Promise.all([
      subscribe(company.organization.id),
      courseFixture({ isPublished: true, language, organizationId: brand.id }),
    ]);

    const ids = [brand.id, company.organization.id];

    await expect(listed(ids)).resolves.toStrictEqual([company.organization.id, brand.id]);

    const brands = await listBrands({ language });

    expect(brands.find(({ id }) => id === brand.id)).toMatchObject({ kind: "zoonk", logo: null });

    expect(brands.find(({ id }) => id === company.organization.id)).toMatchObject({
      kind: "company",
      line: "Sends an invoice in a minute.",
    });
  });

  it("keeps out a company that doesn't pay, a taken-down page and a private preview", async () => {
    const [unpaid, removed, preview] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture({ site: { removedAt: new Date() } }),
      brandSiteFixture({ site: { claimedAt: null } }),
    ]);

    await Promise.all([
      subscribe(removed.organization.id),
      courseFixture({ isPublished: true, language, organizationId: removed.organization.id }),
    ]);

    const ids = [unpaid, removed, preview].map(({ organization }) => organization.id);

    await expect(listed(ids)).resolves.toStrictEqual([]);
  });

  it("finds a brand by a product's name, whatever its accents", async () => {
    const brand = await brandFixture();
    const key = randomUUID();

    await Promise.all([
      productFixture({ name: `Café ${key}`, organizationId: brand.id }),
      courseFixture({ isPublished: true, language, organizationId: brand.id }),
    ]);

    const found = await searchBrands({ language, query: `cafe ${key}` });

    expect(found.map(({ id }) => id)).toStrictEqual([brand.id]);
  });
});
