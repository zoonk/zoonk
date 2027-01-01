import { foundRow } from "@zoonk/db";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { openDashboard } from "./open-dashboard";
import { expect, test } from "./test";
import { subscribeCompany, visitedCompany } from "./visited-company";

const HAD = "Turn on a lamp";
const ALSO = "Dim it for reading";
const NEW = "Hang it straight";
const COURSE = "Light a room";

test("makes a course, which waits for its last lesson and then is there for a visitor, whole", async ({
  browser,
  page,
  visitSite,
}) => {
  const company = await visitedCompany({ name: "Alder Lamps" });
  const { host, organizationId, product } = company;
  const place = { organizationId, productId: product.id };

  await Promise.all([
    subscribeCompany(organizationId),
    pageCourseFixture({ ...place, title: HAD }),
    pageCourseFixture({ ...place, position: 1, title: ALSO }),
  ]);

  await openDashboard({ host, organizationId, page, path: "courses", visitSite });
  await page.getByRole("link", { exact: true, name: "New" }).click();
  await page.getByRole("button", { name: /Get good at it/u }).click();
  await page.getByRole("button", { name: "Write it yourself" }).click();
  await page.getByRole("textbox", { name: "Course name" }).fill(COURSE);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/dashboard\/courses\/[0-9a-f-]{36}$/u);

  const courseUrl = page.url();
  const publish = page.getByRole("button", { name: "Publish" });
  const add = page.getByRole("button", { exact: true, name: "Add a lesson" });

  await expect(add).toBeVisible();
  await expect(publish).toHaveCount(0);

  await add.click();
  await page.getByRole("dialog").getByRole("button", { name: HAD }).click();

  await expect(page.getByRole("link", { name: new RegExp(HAD, "u") })).toBeVisible();

  await add.click();
  await page.getByRole("dialog").getByRole("button", { name: "New lesson" }).click();
  const sheet = page.getByRole("dialog", { name: "New lesson" });
  await sheet.getByRole("textbox").fill(NEW);
  await sheet.getByRole("button", { exact: true, name: "Add" }).click();
  await page.waitForURL(/\/dashboard\/lessons\/[0-9a-f-]{36}\?course=/u);

  const lessonId = foundRow(/lessons\/(?<id>[0-9a-f-]{36})/u.exec(page.url())?.groups?.id);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(company.url);

  await expect(visitor.getByRole("link", { name: new RegExp(HAD, "u") })).toBeVisible();
  await expect(visitor.getByText(COURSE)).toHaveCount(0);

  // The course goes to the lesson that isn't there yet.
  await page.goto(courseUrl);
  await publish.click();
  await page.waitForURL(`**/dashboard/lessons/${lessonId}?**`);

  // Its team drops it for one the page has, and then the course is whole.
  await page.goto(courseUrl);
  await page.getByRole("button", { name: `Change “${NEW}”` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();

  await expect(page.getByRole("link", { name: new RegExp(NEW, "u") })).toHaveCount(0);

  await add.click();
  await page.getByRole("dialog").getByRole("button", { name: ALSO }).click();

  await expect(page.getByRole("link", { name: new RegExp(ALSO, "u") })).toBeVisible();

  await publish.click();

  await expect(page.locator("[data-slot=toast]").first()).toContainText("It’s on your page");

  await visitor.reload();
  await visitor.getByRole("link", { name: new RegExp(COURSE, "u") }).click();

  await expect(visitor.getByRole("heading", { level: 1, name: COURSE })).toBeVisible();

  await expect(visitor.getByRole("link", { name: new RegExp(`${HAD}|${ALSO}`, "u") })).toHaveCount(
    2,
  );
});

test("keeps the last words of a course being made, however slow the save before them is", async ({
  page,
  visitSite,
}) => {
  const { host, organizationId } = await visitedCompany({ name: "Elder Lamps" });
  await subscribeCompany(organizationId);

  await openDashboard({ host, organizationId, page, path: "courses/new", visitSite });
  await page.getByRole("button", { name: "Write it yourself" }).click();
  await page.getByRole("textbox", { name: "Course name" }).fill(COURSE);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/dashboard\/courses\/[0-9a-f-]{36}$/u);

  const answered = Promise.withResolvers<null>();
  const saves: string[] = [];

  await page.route(page.url(), async (route) => {
    if (route.request().method() === "POST") {
      await answered.promise;
    }

    await route.continue();
  });

  page.on("response", (response) => {
    if (response.request().method() === "POST") {
      saves.push(response.url());
    }
  });

  const title = page.getByRole("textbox", { exact: true, name: "Title" });

  for (const words of [NEW, COURSE]) {
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as someone types them.
    await title.fill(words);
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as someone types them.
    await title.blur();
  }

  answered.resolve(null);

  await expect.poll(() => saves.length).toBe(2);

  await page.reload();

  await expect(title).toHaveValue(COURSE);
});
