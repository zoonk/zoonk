import { type Page, type Route } from "@playwright/test";
import { db, foundRow } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { expect, test } from "./fixtures";

async function addJob(page: Page, { company, title }: { company: string; title: string }) {
  await page.getByRole("button", { name: /^Add (?:your work|a job or school)$/u }).click();
  const sheet = page.getByRole("dialog", { name: "Add your work" });
  await sheet.getByLabel("Title").fill(title);
  await sheet.getByLabel("Company").fill(company);
  await sheet.getByRole("button", { name: "Save" }).click();

  await expect(sheet).toBeHidden();
}

async function isInSitemap(page: Page, address: string) {
  const response = await page.request.get("/sitemaps/people/sitemap/0.xml");
  return (await response.text()).includes(`${address}<`);
}

async function openAndCloseSkill(page: Page, name: string) {
  await page.getByRole("link", { name }).click();
  const sheet = page.getByRole("dialog", { name });

  await expect(sheet).toBeVisible();

  await sheet.getByRole("button", { name: "Close" }).click();

  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/skills$/u);
}

/** Holds the request that hides something, and gives back the way to lose it. */
async function holdNextHide(page: Page) {
  const held = Promise.withResolvers<Route>();

  await page.route("**/*", async (route) => {
    if (route.request().postData()?.includes('"isShown":false')) {
      held.resolve(route);
    } else {
      await route.fallback();
    }
  });

  return async () => {
    const route = await held.promise;
    await route.abort("internetdisconnected");
    await page.unrouteAll();
  };
}

test("someone fills their page, keeps one job to themselves, and only the rest is ever public", async ({
  browser,
}) => {
  const user = await createE2EUser(getBaseURL());

  const { username } = foundRow(
    await db.query.users.findFirst({ columns: { username: true }, where: { id: user.id } }),
  );

  const address = `/@${username}`;
  const owner = await (await browser.newContext({ storageState: user.storageState })).newPage();
  const visitor = await (await browser.newContext()).newPage();

  await owner.goto("/page");
  await expectHydrated(owner.getByRole("button", { exact: true, name: "Add your work" }));

  await addJob(owner, { company: "Harbor Clinic", title: "Night nurse" });
  await addJob(owner, { company: "Corner Bakery", title: "Weekend baker" });

  await owner.getByRole("button", { name: /Weekend baker/u }).click();
  const job = owner.getByRole("dialog", { name: "Edit job" });
  await job.getByRole("switch", { name: "On your page" }).click();
  await job.getByRole("button", { name: "Close" }).click();

  await owner.getByRole("link", { exact: true, name: "Skills" }).click();
  await owner.getByRole("button", { exact: true, name: "Add a skill" }).click();
  await owner.getByLabel("What you can do").fill("Wound care");
  await owner.getByRole("button", { name: "Save" }).click();
  await openAndCloseSkill(owner, "Wound care");
  await openAndCloseSkill(owner, "Wound care");
  await owner.getByRole("link", { exact: true, name: "Experience" }).click();

  expect((await visitor.goto(address))?.status()).toBe(404);

  await owner.getByRole("button", { exact: true, name: "Publish" }).click();
  const publish = owner.getByRole("dialog", { name: "What people will see" });

  await expect(publish.getByRole("switch", { name: "Weekend baker" })).not.toBeChecked();

  await publish.getByLabel("What year were you born?").fill("1990");

  const loseHide = await holdNextHide(owner);
  await publish.getByRole("switch", { name: "Wound care" }).click();
  await publish.getByRole("button", { name: "Publish" }).click();
  await loseHide();

  await expect(publish.getByRole("switch", { name: "Wound care" })).toBeChecked();
  expect((await visitor.goto(address))?.status()).toBe(404);

  await publish.getByRole("button", { name: "Publish" }).click();

  await expect(owner.getByRole("img", { name: /^Code for/u })).toBeVisible();

  const opened = await visitor.goto(address);

  await expect(visitor.getByRole("heading", { name: "Night nurse" })).toBeVisible();
  expect(await opened?.text()).not.toContain("Weekend baker");

  // Closing it goes on to the page's own address, which draws the screen again.
  await owner.getByRole("button", { name: "Close" }).click();
  await owner.waitForURL(`**${address}`);

  await owner.getByRole("button", { name: "Screen options" }).click();
  await owner.getByRole("menuitem", { name: "What people see" }).click();

  await expect.poll(() => isInSitemap(visitor, address)).toBe(true);

  await owner.getByRole("switch", { name: "On Google and other searches" }).click();

  await expect.poll(() => isInSitemap(visitor, address)).toBe(false);

  await visitor.goto(address);

  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/u);

  await owner.getByRole("button", { name: "Close" }).click();

  await owner.getByRole("button", { name: "Screen options" }).click();
  await owner.getByRole("menuitem", { name: "Make it private" }).click();
  await owner.getByRole("button", { name: "Make it private" }).click();

  await expect(owner.getByRole("button", { exact: true, name: "Publish" })).toBeVisible();
  expect((await visitor.goto(address))?.status()).toBe(404);
});

test("whoever blocks a person no longer sees their page, until they undo it", async ({
  authenticatedPage: page,
}) => {
  const person = await personFixture();

  await page.goto(`/@${person.username}`);
  const follow = page.getByRole("button", { exact: true, name: "Follow" });
  await expectHydrated(follow);
  await follow.click();

  await expect(page.getByRole("button", { exact: true, name: "Following" })).toBeVisible();

  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "Block" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Block" }).click();

  const blocked = page.getByRole("heading", { level: 1, name: `You blocked ${person.name}` });

  await expect(blocked).toBeVisible();

  await page.goto(`/@${person.username}`);

  await expect(blocked).toBeVisible();
  await expect(follow).toBeHidden();

  await page.getByRole("button", { name: "Undo" }).click();

  await expect(follow).toBeVisible();
});
