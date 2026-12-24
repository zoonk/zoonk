import { expect, test } from "@zoonk/e2e/fixtures";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";

test("a lead teaches a course to the team in a room, and whoever was there has it", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext();

  const { company, group, trainingId, worker } = await openShop({
    baseURL,
    lead: context,
    worker: phone,
  });

  await page.goto(`/c/${company}/courses/${trainingId}`);
  await page.getByRole("link", { name: "Record who was taught in person" }).click();
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  // A search that doesn't get through says so, and never that nobody has that name.
  const actions = `**/courses/${trainingId}/taught`;
  await page.route(actions, (route) => route.abort());
  await page.getByRole("button", { name: "Add people" }).click();

  await expect(page.getByText("Couldn’t load the list.")).toBeVisible();
  await expect(page.getByText("Nobody by that name")).toHaveCount(0);

  await page.unroute(actions);
  await page.getByRole("dialog").getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("dialog").getByRole("button", { name: worker })).toBeVisible();

  await page.getByRole("dialog").getByRole("button", { name: group }).click();

  // A team is only listed: nobody was there until somebody says so. The lead can't record their own.
  await expect(page.getByRole("button", { name: "Record it" })).toBeDisabled();

  await page.getByRole("checkbox", { name: worker }).click();
  await page.getByRole("button", { name: "Record 1 person" }).click();

  await expect(page.getByRole("heading", { name: "1 of 1" })).toBeVisible();

  // Nothing of it is left to do.
  const theirs = await phone.newPage();
  await theirs.goto(`/c/${company}`);

  await expect(theirs.getByText(`Nothing from ${company} today`)).toBeVisible();
});

test("a class that still has to be signed says so, with a message for whoever was there", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext();

  const { company, group, trainingId, worker } = await openShop({
    baseURL,
    lead: context,
    worker: phone,
  });

  const { organizationId } = await prisma.teamsCompany.findFirstOrThrow({
    where: { address: company },
  });

  const rules = { hash: `rules-${company}`, kind: "policy" as const, language: "en" };

  await prisma.teamsText.create({
    data: { ...rules, organizationId, words: "Two people for anything over 50 pounds." },
  });

  await prisma.teamsTraining.update({
    data: { policyHash: rules.hash },
    where: { id: trainingId },
  });

  await page.goto(`/c/${company}/courses/${trainingId}/taught`);
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  await page.getByRole("button", { name: "Add people" }).click();
  await page.getByRole("dialog").getByRole("button", { name: group }).click();
  await page.getByRole("checkbox", { name: worker }).click();
  await page.getByRole("button", { name: "Record 1 person" }).click();

  await expect(page.getByRole("heading", { name: "1 person still has to sign" })).toBeVisible();

  await page.getByRole("button", { name: "Remind 1 person" }).click();
  await page.getByRole("button", { exact: true, name: "Send" }).click();

  await expect(page.getByText("They get it in their work hours")).toBeVisible();

  await page.goto(`/c/${company}/required/${trainingId}`);

  await expect(page.getByText("Signature left")).toBeVisible();
});
