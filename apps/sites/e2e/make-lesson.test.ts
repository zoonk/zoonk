import { type Page, type PlaywrightTestArgs } from "@playwright/test";
import { db, tables } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { dropUploads, openBlobs } from "@zoonk/e2e/open-blobs";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { siteAccount } from "./site-account";
import { type VisitSite, expect, test } from "./test";

const TITLE = "Send an invoice";
const FIRST = "In two minutes you’ll have this.";
const LAST = "Sent. You’ll know when it’s paid.";

const player = (page: Page) => page.getByRole("main", { name: "Lesson content" });
const line = (page: Page) => page.locator("[data-line-field]");

async function takePictures(page: Page) {
  const pictures: { buffer: Buffer; mimeType: string; name: string }[] = [];

  for (const height of [700, 640, 580]) {
    pictures.push({
      // oxlint-disable-next-line no-await-in-loop -- One page shows one thing at a time.
      buffer: await page.screenshot({ clip: { height, width: 900, x: 0, y: 0 } }),
      mimeType: "image/png",
      name: `${String(height)}.png`,
    });
  }

  return pictures;
}

type Fixtures = Pick<PlaywrightTestArgs, "context" | "page"> & { visitSite: VisitSite };

async function writeLesson({ context, page, visitSite }: Fixtures): Promise<string> {
  const [account, { organization }] = await Promise.all([siteAccount(), brandSiteFixture()]);
  const host = `${organization.slug}.zoonk.app`;

  await Promise.all([
    openBlobs(context),
    db
      .insert(tables.members)
      .values({ organizationId: organization.id, role: "owner", userId: account.userId }),
  ]);

  const origin = await visitSite({ cookie: account.cookies, host });
  await page.goto(`${origin}/dashboard/courses`);
  await page.getByRole("link", { name: "New lesson" }).click();
  await page.getByRole("button", { name: /Do something with it/u }).click();
  await page.getByRole("textbox", { name: "Name of the lesson" }).fill(TITLE);
  await page.keyboard.press("Enter");

  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(await takePictures(page));

  await page.waitForURL(/\/dashboard\/lessons\/[0-9a-f-]{36}$/u);

  await line(page).click();
  await page.keyboard.type(FIRST);
  await page.keyboard.press("Enter");

  await page.getByRole("button", { name: "Ring what they press" }).click();
  await line(page).click();
  await page.keyboard.type("Press Send.");
  await page.keyboard.press("Enter");

  await expect(line(page)).toHaveText("");

  await page.keyboard.type(LAST);
  await page.keyboard.press("Enter");

  await page.getByRole("textbox", { name: "Button" }).fill("Open Invoices");
  await page.getByRole("textbox", { name: "Opens" }).fill("example.com/invoices");

  return origin;
}

/** A new lesson can be published once someone played it. */
async function tryOut(page: Page) {
  await page.getByRole("button", { name: "Try it" }).click();

  await expect(player(page).getByText(FIRST)).toBeVisible();

  await page.goBack();
}

/** It opens on a screenshot, so it needs a cover someone picks. */
async function publishUnderCover(page: Page) {
  const publish = page.getByRole("button", { name: "Publish" });
  await publish.click();

  await page
    .getByRole("dialog", { name: "Pick a cover" })
    .getByRole("button", { name: "A receipt" })
    .click();

  await publish.click();
}

test("makes a lesson from three pictures, tries it, and a visitor takes it", async ({
  browser,
  context,
  page,
  visitSite,
}) => {
  const origin = await writeLesson({ context, page, visitSite });
  await tryOut(page);
  await page.reload();
  await page.getByRole("button", { name: /Where it leads/u }).click();
  await publishUnderCover(page);

  const open = page.getByRole("link", { name: "See it" });

  await expect(open).toBeVisible();

  const visitor = await browser.newContext();
  await openBlobs(visitor);
  const lesson = await visitor.newPage();
  await lesson.goto(`${origin}${await open.getAttribute("href")}`);

  await expect(player(lesson).getByText(FIRST)).toBeVisible();
  await expect(player(lesson).getByRole("img").first()).toBeVisible();

  await expectHydrated(player(lesson));

  await lesson.keyboard.press("Enter");

  await expect(player(lesson).getByText("Press Send.")).toBeVisible();

  await lesson.keyboard.press("Enter");

  await expect(player(lesson).getByText(LAST)).toBeVisible();

  await expect(lesson.getByRole("link", { name: "Open Invoices" })).toHaveAttribute(
    "href",
    /^https:\/\/example\.com\/invoices/u,
  );

  await visitor.close();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^1\. /u }).click();
  await line(page).click();
  await page.keyboard.type("Not this. ");
  await page.getByRole("button", { name: `Change “${TITLE}”` }).click();
  await page.getByRole("menuitem", { name: "Throw my changes away" }).click();

  await expect(line(page)).toHaveText(FIRST);
});

test("never publishes over a picture that didn't get through", async ({
  context,
  page,
  visitSite,
}) => {
  await writeLesson({ context, page, visitSite });
  await tryOut(page);
  const [first] = await takePictures(page);
  const publish = page.getByRole("button", { name: "Publish" });

  await page.getByRole("button", { name: /^1\. /u }).click();
  await page.getByRole("button", { name: "More for this screen" }).click();
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Use another picture" }).click();

  const letThrough = await dropUploads(context);
  await (await choosing).setFiles(first ? [first] : []);
  const lost = page.getByText("This picture didn’t get through.");

  await expect(lost).toBeVisible();

  await page.getByRole("button", { name: /Where it leads/u }).click();
  await publish.click();

  // It's taken back to the picture it still lacks.
  await expect(lost).toBeVisible();

  await letThrough();
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(lost).toBeHidden();

  await page.getByRole("button", { name: /Where it leads/u }).click();
  await publishUnderCover(page);

  await expect(page.getByRole("link", { name: "See it" })).toBeVisible();
});
