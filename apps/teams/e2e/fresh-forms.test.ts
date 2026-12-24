import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
import { openShop } from "./_test-utils/shop";

/** Colleagues of the team that already comes with the shop. */
async function addColleagues(company: string, names: readonly string[]): Promise<void> {
  const { groups, organizationId } = await prisma.teamsCompany.findFirstOrThrow({
    include: { groups: true },
    where: { address: company },
  });

  const day = new Date("2026-03-02");
  const groupId = groups[0]?.id ?? "";

  const people = await prisma.teamsPerson.createManyAndReturn({
    data: names.map((name) => ({ approvedAt: day, firstDay: day, name, organizationId })),
  });

  await prisma.teamsStay.createMany({
    data: people.map(({ id: personId }) => ({ fromDay: day, organizationId, personId })),
  });

  await prisma.teamsGroupPerson.createMany({
    data: people.map(({ id: personId }) => ({ groupId, joinedOn: day, organizationId, personId })),
  });
}

async function addTeam(page: Page, group: string): Promise<void> {
  await page.getByRole("button", { name: "Add people" }).click();
  await page.getByRole("dialog").getByRole("button", { name: group }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("a second room starts empty, and only whoever is ticked then gets a record", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext();

  const { company, group, trainingId } = await openShop({ baseURL, lead: context, worker: phone });

  const tag = uniqueTag();
  const [ana, bo, cy] = [`Ana ${tag}`, `Bo ${tag}`, `Cy ${tag}`];
  await addColleagues(company, [ana, bo, cy]);

  const open = () => page.getByRole("link", { name: "Record who was taught in person" }).click();
  const tick = (name: string) => page.getByRole("checkbox", { name }).click();

  await page.goto(`/c/${company}/courses/${trainingId}`);
  await open();
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  await addTeam(page, group);
  await tick(ana);
  await tick(bo);
  await page.getByRole("button", { name: "Record 2 people" }).click();

  await expect(page.getByRole("heading", { name: "2 of 2" })).toBeVisible();

  // By its link, as anybody opens it again. The app kept the page they left.
  await open();

  await expect(page.getByLabel("Taught at")).toHaveValue("");
  await expect(page.getByLabel("Taught by")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Record it" })).toBeDisabled();

  await page.getByLabel("Taught at").fill("The shop");

  // Back and Forward still find what they were writing.
  await page.goBack();

  await expect(page.getByRole("heading", { name: "2 of 2" })).toBeVisible();

  await page.goForward();

  await expect(page.getByLabel("Taught at")).toHaveValue("The shop");

  await page.getByLabel("Taught by").fill("Ruth Adler");
  await addTeam(page, group);
  await tick(cy);
  await page.getByRole("button", { name: "Record 1 person" }).click();

  await expect(page.getByRole("heading", { name: "3 of 3" })).toBeVisible();

  const proofs = await prisma.teamsProof.findMany({
    orderBy: { personName: "asc" },
    select: { personName: true, taughtAt: true, taughtBy: true },
    where: { trainingId },
  });

  expect(proofs).toStrictEqual([
    { personName: ana, taughtAt: "The back room", taughtBy: "Sam Okafor" },
    { personName: bo, taughtAt: "The back room", taughtBy: "Sam Okafor" },
    { personName: cy, taughtAt: "The shop", taughtBy: "Ruth Adler" },
  ]);
});
