import { db, eq, foundRow, tables } from "@zoonk/db";
import { attachFile } from "@zoonk/e2e/attach-file";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture, productFixture, productUseFixture } from "@zoonk/testing/fixtures/products";
import { expect, test } from "./fixtures";

const PHOTO = {
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
  mimeType: "image/png",
  name: "chain.png",
};

test("a visitor brings a photo to a company, and a send that fails loses neither it nor their words", async ({
  page,
}) => {
  const { organization } = await brandSiteFixture({ name: `Halden Bikes ${uniqueTag()}` });
  const isSite = eq(tables.brandSites.organizationId, organization.id);
  const words = "stop my chain slipping on hills";
  const box = page.getByRole("textbox", { name: "What do you want to do?" });
  const material = page.getByRole("list", { name: "Your material" });
  const send = page.getByRole("button", { name: "Build my plan" });

  await page.goto(`/b/${organization.slug}`);
  await expectHydrated(box);
  await attachFile({ file: PHOTO, page, text: "A worn bike chain" });
  await box.fill(words);

  await expect(material).toContainText("chain");

  await db.update(tables.brandSites).set({ removedAt: new Date() }).where(isSite);
  await send.click();

  await expect(page.getByRole("region", { name: "Courses" }).getByRole("alert")).toBeVisible();
  await expect(box).toHaveValue(words);
  await expect(material).toContainText("chain");

  await db.update(tables.brandSites).set({ removedAt: null }).where(isSite);
  await send.click();

  await expect(page).toHaveURL(/\/ask\/[0-9a-f-]{36}$/u);

  const request = foundRow(
    await db.query.onboardingDrafts.findFirst({ where: { organizationId: organization.id } }),
  );

  expect(request).toMatchObject({ prompt: words, sourceIds: [expect.any(String)] });
});

test("someone follows a company and one of its products, and finds both first on the list", async ({
  authenticatedPage: page,
}) => {
  const name = `Alder Bikes ${uniqueTag()}`;
  const { organization, product } = await brandSiteFixture({ name });
  await productUseFixture({ productId: product.id, title: "Fix a flat on the road" });

  await page.goto(`/b/${organization.slug}`);
  const followCompany = page.getByRole("button", { name: `Follow ${name}` });
  await expectHydrated(followCompany);
  await followCompany.click();

  await expect(page.getByRole("button", { name: `Following ${name}` })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Products" }).click();
  await page.getByRole("link", { name: product.name }).click();

  await expect(page.getByRole("heading", { name: "Fix a flat on the road" })).toBeVisible();

  await page.getByRole("button", { name: `Follow ${product.name}` }).click();

  await expect(page.getByRole("button", { name: `Following ${product.name}` })).toBeVisible();

  // The old address of the brands someone follows leads to the list.
  await page.goto("/following");
  await page.waitForURL("**/brands");

  const followed = page.locator("section", {
    has: page.getByRole("heading", { exact: true, name: "Following" }),
  });

  await expect(followed.getByRole("link")).toHaveCount(2);

  // A search narrows what they follow and every other brand alike.
  const search = page.getByRole("searchbox", { name: "Search brands" });
  await search.fill(product.name);

  await expect(followed.getByRole("link", { name })).toHaveCount(2);

  await search.fill("no such brand");

  await expect(followed).toHaveCount(0);
  await expect(page.getByText("“no such brand” isn’t here yet.")).toBeVisible();
});

test("a visitor opens each part of a company nobody claimed, and learns whose courses they are", async ({
  page,
}) => {
  const brand = await brandFixture({ name: `Moss Radios ${uniqueTag()}` });
  const product = await productFixture({ name: "Moss One", organizationId: brand.id });

  await courseFixture({
    description: "Tune it by ear.",
    isPublished: true,
    organizationId: brand.id,
    productId: product.id,
    title: "Find a station in the dark",
  });

  await page.goto(`/b/${brand.slug}`);

  await expect(page.getByRole("link", { name: /Find a station in the dark/u })).toBeVisible();
  await expect(page.getByText("Courses by Zoonk")).toBeVisible();

  const more = page.getByRole("button", { name: "Screen options" });
  const share = page.getByRole("menuitem", { name: "Share" });

  await more.press("Enter");

  await expect(share).toBeVisible();

  await page.keyboard.press("ArrowDown");

  await expect(share).toBeFocused();

  await page.keyboard.press("Escape");

  await expect(more).toBeFocused();

  await page.reload();
  await more.click();

  await expect(share).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("link", { exact: true, name: "Jobs" }).click();

  await expect(page.getByText("No jobs here yet")).toBeVisible();

  await page.getByRole("link", { exact: true, name: "People" }).click();

  await expect(page.getByRole("link", { name: "Add it to your page" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(brand.name);

  expect((await page.goto("/b/no-such-brand/products"))?.status()).toBe(404);
});
