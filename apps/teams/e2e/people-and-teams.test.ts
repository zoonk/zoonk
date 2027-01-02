import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, foundRow, matching, tables } from "../../../packages/db/src/index";
import { openOwnCompany } from "./_test-utils/own-company";
import { HEAVY, giveCourse, openShop } from "./_test-utils/shop";

async function openCompany({
  baseURL,
  browser,
  context,
}: {
  baseURL: string | undefined;
  browser: { newContext: () => Promise<BrowserContext> };
  context: BrowserContext;
}) {
  const shop = await openShop({ baseURL, lead: context, worker: await browser.newContext() });
  const token = randomBytes(32).toString("base64url");
  const invited = `Ivy ${uniqueTag()}`;

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address: shop.company } }),
  );

  await db
    .update(tables.teamsPeople)
    .set({ role: "runs" })
    .where(matching.teamsPeople({ groups: { leads: true }, organizationId }));

  await db
    .insert(tables.teamsPeople)
    .values({
      approvedAt: new Date(),
      email: `ivy-${randomUUID()}@finch.example`,
      inviteDigest: createHash("sha256").update(token).digest("hex"),
      inviteEndsAt: new Date("2099-01-01"),
      name: invited,
      organizationId,
    });

  return { ...shop, invited, token };
}

async function pick(page: Page, { company, names }: { company: string; names: string[] }) {
  await page.goto(`/c/${company}/people`);
  await page.getByRole("button", { exact: true, name: "More" }).click();
  await page.getByRole("menuitem", { name: "Select people" }).click();

  await names.reduce<Promise<void>>(async (earlier, name) => {
    await earlier;
    await page.getByRole("button", { name: new RegExp(name, "u") }).click();
  }, Promise.resolve());
}

/** From the list, where a team's card has their face too. */
async function openPerson(
  page: Page,
  { company, group, worker }: { company: string; group: string; worker: string },
) {
  await page.goto(`/c/${company}/people`);
  await page.getByRole("link", { name: new RegExp(`${worker}.*${group}`, "u") }).click();

  await expect(page.getByRole("heading", { level: 1, name: worker })).toBeVisible();
}

async function tickAndSave(page: Page, group: string) {
  await page.getByRole("checkbox", { name: group }).click();
  await page.getByRole("button", { name: "Save" }).click();
}

test("whoever runs a company moves several people at once, and renames their team", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { company, group, invited, worker } = await openCompany({ baseURL, browser, context });
  const team = `Night ${uniqueTag()}`;

  await pick(page, { company, names: [worker, invited] });
  await page.getByRole("button", { exact: true, name: "Teams" }).click();
  await page.getByRole("button", { name: "New team" }).click();
  await page.getByRole("textbox", { name: "Team name" }).fill(team);
  await page.getByRole("button", { name: "Save" }).last().click();

  await expect(page.getByRole("checkbox", { name: team })).toBeChecked();

  // The old team says one of them is in it: ticked and unticked, both are out.
  await page.getByRole("checkbox", { name: group }).click();
  await tickAndSave(page, group);

  await expect(
    page.getByRole("link", { name: new RegExp(`${worker}.*${team}`, "u") }),
  ).toBeVisible();

  await expect(
    page.getByRole("link", { name: new RegExp(`${worker}.*${group}`, "u") }),
  ).toHaveCount(0);

  await page.goto(`/c/${company}/people?teams=all`);
  await page.getByRole("link", { name: new RegExp(team, "u") }).click();
  await page.getByRole("button", { name: `More about ${team}` }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Team name" }).fill(`${team} shift`);
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `${team} shift` })).toBeVisible();

  await page.getByRole("button", { name: `More about ${team} shift` }).click();
  await page.getByRole("menuitem", { name: "Who’s in it" }).click();
  await page.getByRole("checkbox", { name: invited }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto(`/c/${company}/settings/history`);

  await expect(page.getByText(`took ${invited} out of ${team} shift`)).toBeVisible();
});

test("a day changes for one person or for a team, and what's taken back leaves whoever hasn't started", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const shop = await openCompany({ baseURL, browser, context });
  const { group } = shop;
  await giveCourse(page, shop);

  await openPerson(page, shop);
  const course = page.getByRole("button", { name: "Safe lifting" });
  await course.click();
  await page.getByRole("button", { name: "Change the day" }).click();

  await expect(page.getByText(/^Only .* day changes\.$/u)).toBeVisible();

  await page.getByText("No date", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);

  const cover = page.getByRole("listitem").filter({ has: course });

  await expect(cover).toHaveText("Safe lifting");

  await page.getByRole("link", { name: group }).click();

  // Theirs has no day anymore, and the team's has the one it was given with.
  await expect(cover).toHaveText(/^Safe lifting.+/u);

  await course.click();
  await page.getByRole("button", { name: "Take it back" }).click();

  await expect(
    page.getByText("2 people haven’t started, and won’t have it anymore."),
  ).toBeVisible();

  await page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog"))
    .last()
    .getByRole("button", { name: "Take it back" })
    .click();

  await expect(page.getByText("Nothing yet")).toBeVisible();
});

test("somebody taken out by mistake is back in one press, with their course where they left it", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const shop = await openCompany({ baseURL, browser: { newContext: async () => phone }, context });
  const { company, worker } = shop;
  await giveCourse(page, shop);

  const theirs = await phone.newPage();
  await theirs.goto(`/c/${company}`);
  await theirs.getByRole("link", { name: "Start" }).click();
  await theirs.getByRole("button", { name: "Got it" }).click();
  await theirs.getByRole("button", { name: "Continue" }).click();

  await expect(theirs.getByText(HEAVY.question)).toBeVisible();

  const takeOut = async () => {
    await openPerson(page, shop);
    await page.getByRole("button", { name: `More about ${worker}` }).click();
    await page.getByRole("menuitem", { name: "Take out" }).click();
    await page.getByRole("button", { name: "Take them out" }).click();

    await expect(page.getByText(`${worker} is out`)).toBeVisible();
  };

  await takeOut();
  await theirs.goto(`/c/${company}`);

  await expect(theirs.getByRole("link", { name: "Continue" })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();

  await expect(page.getByText(`${worker} is back`)).toBeVisible();

  await theirs.goto(`/c/${company}`);
  await theirs.getByRole("link", { name: "Continue" }).click();

  await expect(theirs.getByText(HEAVY.question)).toBeVisible();

  await takeOut();
  await page.goto(`/c/${company}/people?search=${encodeURIComponent(worker)}`);

  await expect(page.getByRole("searchbox", { name: "Name or email" })).toHaveValue(worker);

  await page.getByRole("button", { name: `Let back in ${worker}` }).click();

  await expect(page.getByText(`${worker} is back`)).toBeVisible();
});

test("a list with a misspelled team asks once, and one press puts them in the right one", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { company, group } = await openCompany({ baseURL, browser, context });
  const misspelled = group.replace("Shop", "Shopp");

  await page.goto(`/c/${company}/people/add`);

  await page.getByRole("button", { name: "Paste a list, or drop a file" }).click();

  await page
    .getByRole("textbox", { name: "Paste your list" })
    .fill(
      `Name,Email,Team\nAna Chen,ana@finch.example,${misspelled}\nMia Sol,mia@finch.example,Night crew`,
    );

  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { name: `Is “${misspelled}” the same team as “${group}”?` }),
  ).toBeVisible();

  await expect(page.getByRole("checkbox", { exact: false, name: misspelled })).toHaveCount(2);
  await expect(page.getByRole("checkbox", { name: /^Night crew/u })).toBeChecked();

  await page.getByRole("button", { exact: true, name: "Yes" }).click();

  // Whoever isn't on a few pasted names is no question.
  await expect(page.getByText("isn’t on this list")).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "New team" })).toBeVisible();

  await page.getByRole("button", { name: "Add 2 people" }).click();

  await expect(
    page.getByRole("link", { name: new RegExp(`Ana Chen.*${group}`, "u") }),
  ).toBeVisible();

  await page.goto(`/c/${company}/people?teams=all`);

  await expect(page.getByRole("link", { name: /Night crew/u })).toBeVisible();
  await expect(page.getByText(misspelled)).toHaveCount(0);
});

test("somebody invited lands on the first lesson of what their team already has", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const shop = await openCompany({ baseURL, browser, context });
  const { company, group, invited, token } = shop;
  await giveCourse(page, shop);

  await pick(page, { company, names: [invited] });
  await page.getByRole("button", { exact: true, name: "Teams" }).click();
  await tickAndSave(page, group);

  await expect(
    page.getByRole("link", { name: new RegExp(`${invited}.*${group}`, "u") }),
  ).toBeVisible();

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const theirs = await phone.newPage();
  await theirs.goto(`/i/${token}`);
  await theirs.getByRole("button", { name: "Start" }).click();
  await theirs.getByRole("button", { name: "Got it" }).click();

  await expect(theirs.getByText(HEAVY.title).first()).toBeVisible();
  await expect(theirs).toHaveURL(/\/learn\//u);
});

test("an address about people from before leads each person to a page of theirs", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const theirs = await browser.newContext();
  const { company, group, worker } = await openShop({ baseURL, lead: context, worker: theirs });
  const workerPage = await theirs.newPage();
  const home = new RegExp(`/c/${company}$`, "u");

  const openBoth = async (path: string) => {
    await Promise.all([page, workerPage].map((tab) => tab.goto(`/c/${company}${path}`)));

    await expect(page.getByRole("heading", { level: 1, name: group })).toBeVisible();
    await expect(workerPage).toHaveURL(home);
  };

  await openBoth("/people/link");
  await openBoth("/people/teams");

  await db
    .update(tables.teamsPeople)
    .set({ role: "runs" })
    .where(matching.teamsPeople({ company: { address: company }, name: worker }));

  await workerPage.goto(`/c/${company}/people/link`);

  await expect(workerPage).toHaveURL(/\/people\/add$/u);

  await workerPage.goto(`/c/${company}/people/teams`);

  await expect(workerPage.getByRole("link", { name: new RegExp(group, "u") })).toBeVisible();
});

test("whoever asked to join is let in only by a press that shows them", async ({
  baseURL,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  const asking = ["Tessa Quinn", "Bruno Vidal", "Ines Duarte"].map((name) => ({
    email: `${name.split(" ")[0]?.toLowerCase()}-${address}@finch.example`,
    name,
    organizationId,
  }));

  await db.insert(tables.teamsPeople).values(asking);
  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("heading", { name: "3 people want to join" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Let/u })).toHaveCount(0);

  await page.getByRole("button", { exact: true, name: "Open" }).click();
  const sheet = page.getByRole("dialog", { name: "Want to join" });

  await Promise.all(asking.map(({ email }) => expect(sheet.getByText(email)).toBeVisible()));

  await sheet.getByRole("button", { name: "Not ours: Ines Duarte" }).click();

  // Two fit beside one press, with the email of each.
  await expect(sheet.getByText("Ines Duarte")).toBeHidden();

  await page.keyboard.press("Escape");

  await expect(sheet).toBeHidden();
  await expect(page.getByRole("heading", { name: "Tessa and Bruno want to join" })).toBeVisible();
  await expect(page.getByText(`${asking[0]?.email} and ${asking[1]?.email}`)).toBeVisible();

  await page.getByRole("button", { name: "Let both in" }).click();

  await expect(page.getByText("Tessa and Bruno are in")).toBeVisible();
  await expect(page.getByRole("link", { name: /Tessa Quinn/u })).toBeVisible();
});
