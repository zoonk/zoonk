import { db, foundRow, matching, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { PRODUCT_ACTION, RINGED, pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { expect, test } from "./fixtures";

test("a visitor plays a company's lesson from its page on zoonk.com, and is back on the page after", async ({
  page,
}) => {
  const name = `Halden Lamps ${uniqueTag()}`;
  const { organization, product } = await brandSiteFixture({ name });

  await pageCourseFixture({
    organizationId: organization.id,
    productId: product.id,
    title: "Turn on a lamp",
  });

  await page.goto(`/b/${organization.slug}`);
  await page.getByRole("link", { name: /Turn on a lamp/u }).click();
  await page.waitForURL(`**/b/${organization.slug}/lessons/*`);
  await page.getByRole("button", { exact: true, name: RINGED }).click();

  await expect(page.getByRole("link", { name: PRODUCT_ACTION.label })).toHaveAttribute(
    "href",
    PRODUCT_ACTION.url,
  );

  await page.getByRole("link", { name: `More from ${name}` }).click();
  await page.waitForURL(`**/b/${organization.slug}`);

  await expect(page.getByRole("link", { name: /Turn on a lamp.*Finished/u })).toBeVisible();
});

test("a company sees who finished its lesson, once they agreed to share that with it", async ({
  authenticatedPage: page,
  withProgressUser: { id: userId },
}) => {
  const { organization, product } = await brandSiteFixture({ name: `Birch Lamps ${uniqueTag()}` });
  const organizationId = organization.id;

  const { course, lessons } = await pageCourseFixture({ organizationId, productId: product.id });
  const lessonId = foundRow(lessons[0]).id;

  // With a screen between its first and its last, a finish counts only some seconds after the opening.
  await db
    .update(tables.steps)
    .set({ position: 2 })
    .where(matching.steps({ lessonId, position: 1 }));

  await Promise.all([
    libraryStepFixture({ content: { text: "Now dim it." }, lessonId, position: 1 }),
    db.insert(tables.brandPeople).values({ consentedAt: new Date(), organizationId, userId }),
  ]);

  await page.goto(`/b/${organization.slug}/lessons/${course.slug}`);
  await page.getByRole("button", { exact: true, name: RINGED }).click();

  await expect
    .poll(() => db.query.brandPeople.findFirst({ where: { organizationId, userId } }))
    .toMatchObject({ openLessonId: lessonId });

  // Long enough ago to have read it.
  await db
    .update(tables.brandPeople)
    .set({ lessonOpenedAt: new Date(Date.now() - MS_PER_MINUTE) })
    .where(matching.brandPeople({ organizationId, userId }));

  await page.getByRole("button", { exact: true, name: "Continue" }).click();

  await expect
    .poll(() => db.query.brandFinishes.findMany({ where: { lessonId } }))
    .toMatchObject([{ userId }]);
});

test("someone follows a company and one of its products, and finds both first on the list", async ({
  authenticatedPage: page,
}) => {
  const name = `Alder Bikes ${uniqueTag()}`;
  const { organization, product } = await brandSiteFixture({ name });

  await page.goto(`/b/${organization.slug}`);
  const followCompany = page.getByRole("button", { name: `Follow ${name}` });
  await expectHydrated(followCompany);
  await followCompany.click();

  await expect(page.getByRole("button", { name: `Following ${name}` })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "Products" }).click();
  await page.waitForURL(`**/b/${organization.slug}/products`);
  await page.getByRole("link", { name: product.name }).click();

  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();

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

test("a new lesson of a company someone follows opens from their list, ready to play", async ({
  authenticatedPage: page,
  withProgressUser,
}) => {
  const name = `Moss Lamps ${uniqueTag()}`;
  const { organization, product } = await brandSiteFixture({ name });

  await Promise.all([
    db
      .insert(tables.follows)
      .values({
        followedAt: new Date(Date.now() - MS_PER_DAY),
        organizationId: organization.id,
        userId: withProgressUser.id,
      }),
    pageCourseFixture({
      organizationId: organization.id,
      productId: product.id,
      title: "Turn on a lamp",
    }),
  ]);

  await page.goto("/brands");
  await page.getByRole("link", { name: /Turn on a lamp/u }).click();
  await page.waitForURL(`**/b/${organization.slug}/lessons/*`);

  await expect(page.getByRole("button", { exact: true, name: RINGED })).toBeVisible();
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
