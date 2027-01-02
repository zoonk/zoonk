import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "@zoonk/e2e/fixtures";
import { db, foundRow, matching, tables } from "../../../packages/db/src/index";
import { openOwnCompany } from "./_test-utils/own-company";
import { signInNewPerson } from "./account";

/** No other test gives this one, since it's written once for every company there is. */
const CARD = "us-phishing-cards";
const LESSONS = 7;

const WRITE_LAW = fileURLToPath(new URL("_test-utils/write-law.mts", import.meta.url));

const CORE_IMPORTS = new URL("../../../scripts/dev/register-core-imports.mts", import.meta.url)
  .href;

/** What our API does of a law's course, with ready-made lessons in place of a model's. */
async function writeLaw(step: "all" | "name" | "one"): Promise<void> {
  await promisify(execFile)(process.execPath, [
    "--conditions=react-server",
    "--import=tsx",
    `--import=${CORE_IMPORTS}`,
    WRITE_LAW,
    step,
    CARD,
  ]);
}

test("a law's course is written once a company gives it, lesson by lesson, and then it's everybody's", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await writeLaw("name");
  const address = await openOwnCompany({ baseURL, context });

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const email = await signInNewPerson({ baseURL, context: phone, name: "Carla Mendes" });
  const user = foundRow(await db.query.users.findFirst({ where: { email } }));

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  await db
    .update(tables.teamsPeople)
    .set({ email, userId: user.id })
    .where(matching.teamsPeople({ name: "Carla Mendes", organizationId }));

  // She leads a team, so the course has a page for her and its law has none.
  const person = foundRow(
    await db.query.teamsPeople.findFirst({ where: { organizationId, userId: user.id } }),
  );

  const group = foundRow(
    await db.insert(tables.teamsGroups).values({ name: "Support", organizationId }).returning(),
  );

  await db
    .insert(tables.teamsGroupPeople)
    .values({
      groupId: group.id,
      joinedOn: new Date("2026-03-02"),
      leads: true,
      organizationId,
      personId: person.id,
    });

  const carla = await phone.newPage();

  await page.goto(`/c/${address}/required/law/${CARD}`);
  await page.getByRole("button", { name: "Give it to…" }).click();

  const sheet = page.getByRole("dialog");

  // Everybody is picked already, since it's for everybody.
  await expect(
    sheet.getByText("It isn’t written yet. People get it as soon as it is."),
  ).toBeVisible();

  await page.getByRole("button", { name: /^Give to \d/u }).click();

  // Each lesson is there by name, on its way, and nobody has it yet. The page before it is kept, hidden.
  const lessons = page
    .getByRole("main")
    .locator("[data-slot=picture-cards] > li")
    .filter({ visible: true });

  await expect(lessons).toHaveCount(LESSONS);
  await expect(lessons.getByLabel("Getting ready…")).toHaveCount(LESSONS);

  await carla.goto(`/c/${address}`);

  await expect(carla.getByRole("link", { name: "Start" })).toBeHidden();

  // There's nothing of ours to copy yet.
  await page.getByRole("button", { name: "More" }).click();

  await expect(page.getByRole("menuitem", { name: "Take it off the list" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Change the lessons" })).toBeHidden();

  await page.keyboard.press("Escape");

  await writeLaw("one");

  // It turns on the page somebody left open.
  await expect(lessons.getByLabel("Getting ready…")).toHaveCount(LESSONS - 1);
  await expect(lessons.first().getByLabel("Getting ready…")).toBeHidden();

  await writeLaw("all");

  await expect(page.getByText("0 of 2 people")).toBeVisible();

  // The same cards, which open now.
  await expect(lessons.getByLabel("Getting ready…")).toHaveCount(0);
  await expect(lessons.getByRole("link")).toHaveCount(LESSONS);

  // Whoever leads a team tries one and is back where they were.
  const { pathname } = new URL(page.url());
  await carla.goto(pathname);
  await carla.getByRole("main").locator("[data-slot=picture-cards] a").first().click();
  await carla.getByRole("link", { name: "Leave" }).click();

  await expect(carla).toHaveURL((url) => url.pathname.endsWith(pathname));
  await expect(carla.getByRole("heading", { level: 1 })).toBeVisible();

  await carla.goto(`/c/${address}`);
  await carla.getByRole("link", { name: "Start" }).click();
  // Once, before anybody's first course there: who sees what.
  await carla.getByRole("button", { name: "Got it" }).click();

  await expect(carla.getByRole("button", { name: "Continue" })).toBeVisible();
});
