import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, foundRow, tables } from "../../../packages/db/src/index";
import { listTeam } from "./_test-utils/list-team";
import { openShop } from "./_test-utils/shop";

async function addColleagues(company: string, names: readonly string[]): Promise<void> {
  const { groups, organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({
      where: { address: company },
      with: { groups: true },
    }),
  );

  const day = new Date("2026-03-02");
  const groupId = groups[0]?.id ?? "";

  const people = await db
    .insert(tables.teamsPeople)
    .values(
      names.map((name, index) => ({
        approvedAt: day,
        email: `colleague-${index}@${company}.example`,
        firstDay: day,
        name,
        organizationId,
      })),
    )
    .returning();

  if (people.length > 0) {
    await db
      .insert(tables.teamsStays)
      .values(people.map(({ id: personId }) => ({ fromDay: day, organizationId, personId })));
  }

  if (people.length > 0) {
    await db
      .insert(tables.teamsGroupPeople)
      .values(
        people.map(({ id: personId }) => ({ groupId, joinedOn: day, organizationId, personId })),
      );
  }
}

async function addTeam(page: Page, group: string): Promise<void> {
  await page.getByRole("button", { name: "Add people" }).click();
  await listTeam(page, group);

  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("a second room starts empty, and only whoever is picked then gets a record", async ({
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

  const tag = uniqueTag();
  const [ana, bo, cy] = [`Ana ${tag}`, `Bo ${tag}`, `Cy ${tag}`];
  await addColleagues(company, [ana, bo, cy]);

  const open = async () => {
    await page.getByRole("button", { exact: true, name: "More" }).click();
    await page.getByRole("menuitem", { name: "Record a class" }).click();
  };

  const press = (name: string) => page.getByRole("button", { name }).click();

  await page.goto(`/c/${company}/courses/${trainingId}`);
  await open();
  await page.getByLabel("Taught at").fill("The back room");
  await page.getByLabel("Taught by").fill("Sam Okafor");
  await addTeam(page, group);
  // They come picked, and two of them weren’t there.
  await press(cy);
  await press(worker);
  await page.getByRole("button", { name: "Record 2 people" }).click();

  await expect(page.getByText("2 of 2 people")).toBeVisible();

  await open();

  await expect(page.getByLabel("Taught at")).toHaveValue("");
  await expect(page.getByLabel("Taught by")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Say where it was" })).toBeDisabled();

  await page.getByLabel("Taught at").fill("The shop");

  await page.goBack();

  await expect(page.getByText("2 of 2 people")).toBeVisible();

  await page.goForward();

  await expect(page.getByLabel("Taught at")).toHaveValue("The shop");

  await page.getByLabel("Taught by").fill("Ruth Adler");
  await addTeam(page, group);
  await page.getByRole("button", { name: "Nobody" }).click();
  await press(cy);
  await page.getByRole("button", { name: "Record 1 person" }).click();

  await expect(page.getByText("3 of 3 people")).toBeVisible();

  const proofs = await db.query.teamsProofs.findMany({
    columns: { personName: true, taughtAt: true, taughtBy: true },
    orderBy: { personName: "asc" },
    where: { trainingId },
  });

  expect(proofs).toStrictEqual([
    { personName: ana, taughtAt: "The back room", taughtBy: "Sam Okafor" },
    { personName: bo, taughtAt: "The back room", taughtBy: "Sam Okafor" },
    { personName: cy, taughtAt: "The shop", taughtBy: "Ruth Adler" },
  ]);
});
