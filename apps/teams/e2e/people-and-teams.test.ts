import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
import { HEAVY, giveCourse, openShop } from "./_test-utils/shop";

/** Lena runs the whole company, and somebody new was invited and never came in. */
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

  const { organizationId } = await prisma.teamsCompany.findFirstOrThrow({
    where: { address: shop.company },
  });

  await prisma.teamsPerson.updateMany({
    data: { role: "runs" },
    where: { groups: { some: { leads: true } }, organizationId },
  });

  await prisma.teamsPerson.create({
    data: {
      approvedAt: new Date(),
      email: `ivy-${randomUUID()}@finch.example`,
      inviteDigest: createHash("sha256").update(token).digest("hex"),
      inviteEndsAt: new Date("2099-01-01"),
      name: invited,
      organizationId,
    },
  });

  return { ...shop, invited, token };
}

async function pick(page: Page, { company, names }: { company: string; names: string[] }) {
  await page.goto(`/c/${company}/people`);
  await page.getByRole("button", { name: "Select" }).click();

  await names.reduce<Promise<void>>(async (earlier, name) => {
    await earlier;
    await page.getByRole("checkbox", { name }).click();
  }, Promise.resolve());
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
  await page.getByRole("checkbox", { name: group }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(
    page.getByRole("link", { name: new RegExp(`${worker}.*${team}`, "u") }),
  ).toBeVisible();

  await expect(
    page.getByRole("link", { name: new RegExp(`${worker}.*${group}`, "u") }),
  ).toHaveCount(0);

  await page.goto(`/c/${company}/people/teams`);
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
  const { company, group, worker } = shop;
  await giveCourse(page, shop);

  await page.goto(`/c/${company}/people`);
  await page.getByRole("link", { name: new RegExp(worker, "u") }).click();
  await page.getByRole("button", { name: "More about Safe lifting" }).click();
  await page.getByRole("menuitem", { name: "Change the day" }).click();

  await expect(page.getByText(/^Only .* day changes\.$/u)).toBeVisible();

  await page.getByText("No date", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/^by /u)).toHaveCount(0);

  await page.getByRole("link", { name: group }).click();

  await expect(page.getByText(/^by /u)).toBeVisible();

  await page.getByRole("button", { name: "More about Safe lifting" }).click();
  await page.getByRole("menuitem", { name: "Take it back" }).click();

  await expect(
    page.getByText("2 people haven’t started, and won’t have it anymore."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Take it back" }).click();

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
    await page.goto(`/c/${company}/people`);
    await page.getByRole("link", { name: new RegExp(worker, "u") }).click();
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

  // Found out later, by whoever looks for the name.
  await takeOut();
  await page.goto(`/c/${company}/people?search=${encodeURIComponent(worker)}`);

  await expect(page.getByRole("searchbox", { name: "Search people" })).toHaveValue(worker);

  await page.getByRole("button", { name: `Bring ${worker} back` }).click();

  await expect(page.getByRole("link", { name: new RegExp(worker, "u") })).toBeVisible();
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

  await page
    .getByRole("textbox", { name: "Or paste their names" })
    .fill(`Name,Email,Team\nAna Chen,ana@finch.example,${misspelled}\nMia Sol,,Night crew`);

  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Is this the same team?" })).toBeVisible();
  await expect(page.getByText(`New teams: ${misspelled} and Night crew`)).toBeVisible();
  await expect(page.getByText(/^Mia Sol has no email/u)).toBeVisible();
  // Two pasted names say nothing of everybody else.
  await expect(page.getByRole("heading", { name: "Not on this list" })).toHaveCount(0);

  await page.getByRole("radiogroup").getByText("Yes", { exact: true }).click();

  await expect(page.getByText("New team: Night crew")).toBeVisible();

  await page.getByRole("button", { name: "Add 2 people" }).click();

  await expect(
    page.getByRole("link", { name: new RegExp(`Ana Chen.*${group}`, "u") }),
  ).toBeVisible();

  await page.goto(`/c/${company}/people/teams`);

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
  await page.getByRole("checkbox", { name: group }).click();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Select" })).toBeVisible();

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const theirs = await phone.newPage();
  await theirs.goto(`/i/${token}`);
  await theirs.getByRole("button", { name: "Open it" }).click();
  await theirs.getByRole("button", { name: "Got it" }).click();

  await expect(theirs.getByText(HEAVY.title).first()).toBeVisible();
  await expect(theirs).toHaveURL(/\/learn\//u);
});
