import { type Browser, type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { db, eq, foundRow, tables } from "../../../packages/db/src/index";
import { listTeam } from "./_test-utils/list-team";
import { openShop } from "./_test-utils/shop";

async function openClass({
  baseURL,
  browser,
  lead,
}: {
  baseURL: string | undefined;
  browser: Browser;
  lead: BrowserContext;
}) {
  const phone = await browser.newContext();
  return { ...(await openShop({ baseURL, lead, worker: phone })), phone };
}

/** Their team came picked, without whoever leads it, who can't record their own. */
async function recordOne(page: Page, worker: string) {
  await expect(page.getByRole("button", { name: worker })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Record 1 person" }).click();
}

test("a lead teaches a course to the team in a room, and whoever was there has it", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { company, group, phone, trainingId, worker } = await openClass({
    baseURL,
    browser,
    lead: context,
  });

  await page.goto(`/c/${company}/courses/${trainingId}`);
  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Record a class" }).click();
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  const actions = `**/courses/${trainingId}/taught`;
  await page.route(actions, (route) => route.abort());
  await page.getByRole("button", { name: "Add people" }).click();

  await expect(page.getByText("Couldn’t load the list.")).toBeVisible();
  await expect(page.getByText("Nobody by that name")).toHaveCount(0);

  await page.unroute(actions);
  await page.getByRole("dialog").getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("dialog").getByRole("checkbox", { name: worker })).toBeVisible();

  await listTeam(page, group);

  await recordOne(page, worker);

  await expect(page.getByText("1 of 1 person")).toBeVisible();

  const theirs = await phone.newPage();
  await theirs.goto(`/c/${company}`);

  await expect(
    theirs.getByRole("listitem").filter({ hasText: "Safe lifting" }).getByText("Done"),
  ).toBeAttached();
});

/** One word to a browser, and wider than a phone. */
const ADDRESS = "www.nyc.gov/html/cchr/html/home/home.shtml/what-to-lift-and-what-to-leave";

test("a class that still has to be signed says so, with a message for whoever was there", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { company, group, phone, trainingId, worker } = await openClass({
    baseURL,
    browser,
    lead: context,
  });

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address: company } }),
  );

  const rules = { hash: `rules-${company}`, kind: "policy" as const, language: "en" };

  await db
    .insert(tables.teamsTexts)
    .values({ ...rules, organizationId, words: `Two people over 50 pounds: ${ADDRESS}` });

  await db
    .update(tables.teamsTrainings)
    .set({ policyHash: rules.hash })
    .where(eq(tables.teamsTrainings.id, trainingId));

  await page.goto(`/c/${company}/courses/${trainingId}/taught`);
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  await page.getByRole("button", { name: "Add people" }).click();
  await listTeam(page, group);
  await recordOne(page, worker);

  await expect(page.getByRole("heading", { name: "1 person still has to sign" })).toBeVisible();

  await page.getByRole("button", { name: /^Remind /u }).click();
  await page.getByRole("button", { exact: true, name: "Send" }).click();

  await expect(page.getByText("Sent to 1 person")).toBeVisible();

  await page.goto(`/c/${company}/required/${trainingId}`);

  await page.getByRole("button", { name: worker }).click();

  await expect(page.getByRole("dialog").getByText("Signature left")).toBeVisible();

  const { id: workId } = foundRow(await db.query.teamsWorks.findFirst({ where: { trainingId } }));
  const theirs = await phone.newPage();
  await theirs.setViewportSize({ height: 740, width: 360 });
  await theirs.goto(`/c/${company}/finish/${workId}`);
  await theirs.getByRole("button", { name: "Got it" }).click();

  await expect(theirs.getByRole("button", { name: "I read it and I sign" })).toBeVisible();

  // A phone draws a page as wide as its widest word, and the button goes past the edge with it.
  const past = await theirs.evaluate(
    () => document.documentElement.scrollWidth - globalThis.innerWidth,
  );

  expect(past).toBeLessThanOrEqual(0);
});
