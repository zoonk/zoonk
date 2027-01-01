import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { centerOf, expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, eq, foundRow, matching, tables } from "../../../packages/db/src/index";
import { writeCourse } from "./_test-utils/shop";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

test.use({ viewport: { height: 844, width: 390 } });

async function openCompany(page: Page): Promise<{ address: string; name: string }> {
  const name = `Finch ${uniqueTag()}`;

  await page.getByRole("textbox", { name: "What’s your company called?" }).fill(name);
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "What does your team need?" })).toBeVisible();

  return { address: new URL(page.url()).pathname.split("/").at(-1) ?? "", name };
}

async function tapTwice(page: Page, button: Locator): Promise<void> {
  // A sheet is still sliding in when its button is found.
  await button.click({ trial: true });
  const { x, y } = await centerOf(button);
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
}

async function openPayingCompany({
  baseURL,
  context,
  page,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  page: Page;
}) {
  await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  await page.goto("/new");
  const opened = await openCompany(page);
  await startPaying(opened.name);
  return opened;
}

/** The address of a link its owner just made, for a phone nobody is logged in on yet. */
async function makeLink(page: Page, { address, browser }: { address: string; browser: Browser }) {
  await page.goto(`/c/${address}/people/add`);
  await page.getByRole("button", { name: "Send a link" }).click();
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = page.getByRole("dialog").getByText(/\/j\//u);

  await expect(link).toBeVisible();

  const path = new URL(await link.innerText()).pathname;
  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  return { path, phone };
}

/** Noah Reyes asks to join by a link its owner just made, and waits on their phone. */
async function askByLink({
  address,
  baseURL,
  browser,
  page,
}: {
  address: string;
  baseURL: string | undefined;
  browser: Browser;
  page: Page;
}): Promise<{ colleague: Page; email: string }> {
  const { path, phone } = await makeLink(page, { address, browser });
  const email = await signInNewPerson({ baseURL, context: phone, name: "Noah Reyes" });
  const colleague = await phone.newPage();
  await colleague.goto(path);

  await expect(colleague.getByText(`sees the email you log in with: ${email}`)).toBeVisible();

  await colleague.getByRole("button", { name: "Ask to join" }).click();

  await expect(colleague).toHaveURL(/\/waiting/u);

  return { colleague, email };
}

/** Up to what the list brings, and the first thing it asks. */
async function pasteList(page: Page, { address, list }: { address: string; list: string }) {
  await page.goto(`/c/${address}/people/add`);
  await page.getByRole("button", { name: "Paste a list, or drop a file" }).click();
  await page.getByRole("textbox", { name: "Paste your list" }).fill(list);
  await page.getByRole("button", { name: "Continue" }).click();
}

async function addEveryone(page: Page) {
  // With somebody left out it says how many come.
  await page.getByRole("button", { name: /^Add (?:everyone|\d+ (?:person|people))$/u }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
}

/** What the email that leaves carries. */
async function inviteByEmail(email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");

  await db
    .update(tables.teamsPeople)
    .set({
      inviteDigest: createHash("sha256").update(token).digest("hex"),
      inviteEndsAt: new Date("2099-01-01"),
    })
    .where(eq(tables.teamsPeople.email, email));

  return token;
}

test("somebody types their people one by one, and they're in with nothing else to answer", async ({
  baseURL,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  await page.goto(`/c/${address}/people/add`);
  await page.getByRole("textbox", { name: "Name, 1" }).fill("Ivy Stone");
  await page.getByRole("textbox", { name: "Work email, Ivy Stone" }).fill("ivy@finch.example");
  await page.getByRole("textbox", { name: "Name, 2" }).fill("Dan Cho");

  await expect(page.getByRole("button", { name: "Invite 1 person" })).toBeVisible();

  await page.getByRole("textbox", { name: "Work email, Dan Cho" }).fill("dan@finch.example");

  await page.getByRole("button", { name: "Invite 2 people" }).click();

  await expect(page.getByRole("link", { name: /Ivy Stone/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dan Cho/u })).toBeVisible();
});

test("a course typed to somebody who shares a name with whoever gives it goes to them alone", async ({
  baseURL,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address } }),
  );

  const { trainingId } = await writeCourse(organizationId);
  const email = "maya.k.torres@finch.example";

  await page.goto(`/c/${address}/courses/${trainingId}`);
  await page.getByRole("button", { name: "Give it to…" }).click();

  const sheet = page.getByRole("dialog", { name: "Safe lifting" });
  await sheet.getByRole("textbox", { name: "Name" }).fill("Maya Torres");
  await sheet.getByRole("textbox", { name: "Work email" }).fill(email);
  await sheet.getByRole("button", { name: "Give to 1 person" }).click();

  await expect(sheet.getByRole("heading", { name: "Is this the same Maya Torres?" })).toBeVisible();

  const given = { where: { trainingId }, with: { person: { columns: { email: true } } } } as const;

  // Nobody gets it, and nobody new is in, before that has an answer.
  await expect(db.query.teamsWorks.findMany(given)).resolves.toStrictEqual([]);

  await expect(db.query.teamsPeople.findMany({ where: { organizationId } })).resolves.toHaveLength(
    1,
  );

  await sheet.getByRole("button", { name: "No" }).click();
  await sheet.getByRole("button", { name: "Give to 1 person" }).click();

  await expect(page.getByText("Given to 1 person")).toBeVisible();
  await expect(db.query.teamsWorks.findMany(given)).resolves.toMatchObject([{ person: { email } }]);
});

test("somebody opens a company, and a colleague comes in by a link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  const { colleague, email } = await askByLink({ address, baseURL, browser, page });

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("heading", { name: "Noah Reyes wants to join" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("button", { name: "Let in" }).click();

  await expect(page.getByText("1 person is in")).toBeVisible();

  await expect(page.getByRole("link", { name: /Maya Torres/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toBeVisible();

  await colleague.goto(`/c/${address}`);

  await expect(colleague.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();
  await expect(colleague.getByRole("link", { name: "People" })).toHaveCount(0);
});

test("whoever's session ended on another device logs in and comes back to the page they were on", async ({
  baseURL,
  context,
  page,
}) => {
  const email = await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  await page.goto("/new");
  const { address } = await openCompany(page);
  await db.delete(tables.sessions).where(matching.sessions({ user: { email } }));

  // One of the company's places, one opened by an id and one of its full screens, each in a tab of its own.
  const paths = ["/courses", `/people/${randomUUID()}`, "/leaving"];

  await Promise.all(
    paths.map(async (path) => {
      const tab = await context.newPage();
      await tab.goto(`/c/${address}${path}`);

      await expect(tab.getByRole("heading", { name: "Log in to continue" })).toBeVisible();

      await expect(tab.getByRole("link", { name: "Continue" })).toHaveAttribute(
        "href",
        new RegExp(encodeURIComponent(`/c/${address}${path}`), "u"),
      );
    }),
  );
});

test("a pasted list brings everybody at once, and one of them comes in by their invitation", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  const email = `ivy-${uniqueTag()}@finch.example`;
  await pasteList(page, { address, list: `Ivy Stone, ${email}\nDan Cho, dan@finch\nBo Lin` });

  // One at a time: the first is put right and the other stays out.
  await expect(page.getByRole("heading", { name: "What’s Dan Cho’s work email?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add /u })).toHaveCount(0);

  await page.getByRole("textbox", { name: "Work email" }).fill(`dan-${uniqueTag()}@finch.example`);

  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("heading", { name: "What’s Bo Lin’s work email?" })).toBeVisible();

  await page.getByRole("button", { name: "Leave out" }).click();

  await addEveryone(page);

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Ivy Stone/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Dan Cho/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Bo Lin/u })).toHaveCount(0);

  const token = await inviteByEmail(email);

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const ivy = await phone.newPage();
  await ivy.goto(`/i/${token}`);

  await expect(ivy.getByRole("heading", { name: "Welcome, Ivy" })).toBeVisible();

  await ivy.getByRole("button", { name: "Start" }).click();

  await expect(ivy.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();

  await ivy.goto(`/i/${token}`);

  await expect(ivy).toHaveURL(new RegExp(`/c/${address}$`, "u"));

  await ivy.getByRole("button", { name: "Ivy Stone, account" }).click();
  await ivy.getByRole("menuitem", { name: "Language" }).click();
  await ivy.getByRole("button", { name: "Español" }).click();

  await expect(ivy).toHaveURL(new RegExp(`/es/c/${address}$`, "u"));

  await ivy.goto(`/en/c/${address}/practice`);

  await expect(ivy).toHaveURL(new RegExp(`/es/c/${address}/practice$`, "u"));
});

test("an invitation opens for its own email alone, and a list lets in whoever asked with theirs", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });
  const { colleague: noah, email } = await askByLink({ address, baseURL, browser, page });

  const invited = `ivy-${uniqueTag()}@finch.example`;
  await pasteList(page, { address, list: `Noah Reyes, ${email}\nIvy Stone, ${invited}` });
  await addEveryone(page);

  await noah.goto(`/i/${await inviteByEmail(invited)}`);

  await expect(
    noah.getByRole("heading", { name: `This invitation is for ${invited}` }),
  ).toBeVisible();

  await expect(noah.getByRole("button", { name: "Use another account" })).toBeVisible();

  await noah.goto(`/c/${address}`);

  await expect(noah.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toHaveCount(1);
  await expect(page.getByText("Noah Reyes wants to join")).toHaveCount(0);
});

test("a link asks whoever logged in from somewhere else for an email of the company's", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  await db
    .update(tables.teamsCompanies)
    .set({ emailDomain: `${address}.example` })
    .where(eq(tables.teamsCompanies.address, address));

  const { path, phone } = await makeLink(page, { address, browser });
  const stranger = await phone.newPage();
  await stranger.goto(path);

  await expect(stranger.getByText(`Log in with your ${address}.example email`)).toBeVisible();

  await signInNewPerson({ baseURL, context: phone, name: "Noah Reyes" });
  await stranger.goto(path);

  await expect(stranger.getByRole("button", { name: "Use another account" })).toBeVisible();
  await expect(stranger.getByRole("button", { name: "Ask to join" })).toHaveCount(0);

  // Whoever made it can end it, and then it leads nobody in.
  await page.goto(`/c/${address}/people/add`);
  await page.getByRole("button", { name: "Stop it" }).click();

  await expect(page.getByRole("heading", { name: "Links to join" })).toHaveCount(0);

  await stranger.goto(path);

  await expect(stranger.getByRole("button", { name: "Use another account" })).toHaveCount(0);
});

test("whoever has no plan reads the price before sending a link, and a yes opens the plan", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Rosa Lima" });
  await page.goto("/new");
  const { address, name } = await openCompany(page);

  const { colleague: noah } = await askByLink({ address, baseURL, browser, page });

  await expect(page.getByText("$5 for each person, each month")).toBeVisible();

  await page.goto(`/c/${address}`);

  await expect(page.getByRole("heading", { name: "Noah wants to join" })).toBeVisible();

  await page.getByRole("button", { name: "Let in" }).click();

  const plan = page.getByRole("dialog", { name: "Bring your team in" });

  await expect(plan.getByText("$10 a month")).toBeVisible();

  await plan.getByRole("button", { name: "Close" }).click();

  // What was pressed stays, so a second press never answers what comes next.
  await expect(
    page.getByRole("heading", { name: "They get in once your plan starts" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Next" }).click();

  await expect(
    page.getByRole("heading", { name: "1 person gets in once your plan starts" }),
  ).toBeVisible();

  await noah.reload();

  await expect(noah.getByRole("heading", { name: `${name} opens soon` })).toBeVisible();
});

test("two quick taps open one company, and going back leads to it", async ({
  baseURL,
  browser,
}) => {
  const phone = await browser.newContext({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { height: 844, width: 390 },
  });

  const email = await signInNewPerson({ baseURL, context: phone, name: "Sofia Prado" });
  const page = await phone.newPage();
  await page.goto("/new");

  await page
    .getByRole("textbox", { name: "What’s your company called?" })
    .fill(`Salon ${uniqueTag()}`);

  const go = page.getByRole("button", { name: "Continue" });
  await expectHydrated(go);
  await tapTwice(page, go);

  await expect(page).toHaveURL(/\/c\/[^/]+$/u);

  const opened = await db.query.teamsPeople.findMany({ where: { email, role: "owns" } });

  expect(opened).toHaveLength(1);

  const made = page.url();
  await page.goBack();

  await expect(page).toHaveURL(made);

  await phone.close();
});

test("a link to a company's page opens it for whoever the company listed, once they press", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address, name } = await openPayingCompany({ baseURL, context, page });

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const email = await signInNewPerson({ baseURL, context: phone, name: "Donna Reeve" });

  const donna = await phone.newPage();
  await donna.goto(`/c/${address}/courses`);

  await expect(donna.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await pasteList(page, { address, list: `Donna Reeve, ${email}` });
  await addEveryone(page);

  await donna.goto(`/c/${address}/courses`);

  await expect(donna.getByRole("heading", { name: `${name} added you` })).toBeVisible();

  await donna.getByRole("button", { name: "Continue" }).click();

  // Whoever learns there has their courses on Home.
  await expect(donna).toHaveURL(new RegExp(`/c/${address}$`, "u"));
  await expect(donna.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
});

test("somebody logged in with a private email comes back to the company's link with another one", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });
  const { path, phone } = await makeLink(page, { address, browser });
  const email = await signInNewPerson({ baseURL, context: phone, name: "Olga Reis" });
  const colleague = await phone.newPage();
  await colleague.goto(path);

  await expect(colleague.getByText(email)).toBeVisible();

  await colleague.getByRole("button", { name: "Use another account" }).click();

  await expect(colleague.getByText("Log in with the email you use at work")).toBeVisible();
  await expect(colleague).toHaveURL(path);
});
