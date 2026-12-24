import { expect, test } from "@zoonk/e2e/fixtures";
import { prisma } from "../../../packages/db/src/index";
import { HEAVY, openShop } from "./_test-utils/shop";

test("whoever keeps a course right is asked on their Today, reads it again and says it still is", async ({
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

  const keeper = await prisma.teamsPerson.findFirstOrThrow({ where: { name: worker } });

  await prisma.teamsTraining.update({
    data: { askKeeperOn: new Date("2026-01-05"), keeperId: keeper.id },
    where: { id: trainingId },
  });

  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));

  await page.goto(`/c/${company}`);
  await page.getByRole("link", { name: /Is it still right\?/u }).click();

  await expect(page.getByRole("heading", { name: "Is Safe lifting still right?" })).toBeVisible();

  // Opened by its own address too, as from the email.
  await page.reload();
  await page.getByRole("link", { name: HEAVY.title }).click();
  // What the company sees of them, once, before the first lesson.
  await page.getByRole("button", { name: "Got it" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: HEAVY.wrong }).click();
  await page.getByRole("button", { name: "Check" }).click();

  await expect(page.getByText("That’s how most backs go.")).toBeVisible();

  await page.goto(`/c/${company}/courses/${trainingId}/still-right`);
  await page.getByRole("button", { name: "It’s still right" }).click();

  await expect(page.getByText(`Nothing from ${company} today`)).toBeVisible();
  await expect(page.getByText("Is it still right?")).toHaveCount(0);

  expect(errors).toStrictEqual([]);
});
