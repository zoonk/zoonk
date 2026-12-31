import { expect, test } from "@zoonk/e2e/fixtures";
import { db, eq, foundRow, tables } from "../../../packages/db/src/index";
import { HEAVY, openShop } from "./_test-utils/shop";

test("whoever keeps a course right is asked on their Home, reads it again and says it still is", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const outside = await browser.newContext();

  // The one who keeps it only learns there: no role is needed to be asked, or to answer.
  const { company, trainingId, worker } = await openShop({
    baseURL,
    lead: outside,
    worker: context,
  });

  const keeper = foundRow(await db.query.teamsPeople.findFirst({ where: { name: worker } }));

  await db
    .update(tables.teamsTrainings)
    .set({ askKeeperOn: new Date("2026-01-05"), keeperId: keeper.id })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));

  await page.goto(`/c/${company}`);

  const asked = page.getByRole("button", { name: "Is “Safe lifting” still right?" });
  const cover = page.getByRole("heading", { name: "Is “Safe lifting” still right?" });

  // It waits as a card behind what they were given, and a press brings it to the cover.
  await asked.click();

  await expect(cover).toBeVisible();

  await page.getByRole("link", { name: "Read it" }).click();

  await expect(page.getByRole("heading", { name: "Is Safe lifting still right?" })).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: HEAVY.title }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: HEAVY.wrong }).click();
  await page.getByRole("button", { name: "Check" }).click();

  await expect(page.getByText(HEAVY.reason)).toBeVisible();

  await page.goto(`/c/${company}`);
  await asked.click();
  await page.getByRole("button", { name: "Still right" }).click();

  await expect(page.getByRole("heading", { name: "“Safe lifting” stays as it is" })).toBeVisible();

  await page.reload();

  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
  await expect(asked).toHaveCount(0);

  expect(errors).toStrictEqual([]);
});
