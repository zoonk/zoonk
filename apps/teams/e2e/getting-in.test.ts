import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { centerOf, expectHydrated } from "@zoonk/e2e/hydration";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, eq, matching, tables } from "../../../packages/db/src/index";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

test.use({ viewport: { height: 844, width: 390 } });

async function openCompany(page: Page): Promise<{ address: string; name: string }> {
  const name = `Finch ${uniqueTag()}`;

  // Nobody has this address, so it asks for the name instead of reading a site.
  await page.getByRole("textbox").fill("finch.invalid");
  await page.getByRole("button", { name: "Continue" }).click();

  const asked = page.getByRole("dialog", { name: "Company name" });
  await asked.getByRole("textbox").fill(name);

  // A phone loads the page again after another app.
  await page.reload();

  await expect(asked.getByRole("textbox")).toHaveValue(name);

  await asked.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Bring your people" })).toBeVisible();

  await page.getByRole("link", { name: "Later" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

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
}): Promise<Page> {
  await page.goto(`/c/${address}/people/link`);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByText(/\/j\//u).innerText();

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  await signInNewPerson({ baseURL, context: phone, name: "Noah Reyes" });
  const colleague = await phone.newPage();
  await colleague.goto(new URL(/https?:\/\/\S+/u.exec(link)?.[0] ?? "").pathname);
  await colleague.getByRole("button", { name: "Ask to join" }).click();

  await expect(colleague).toHaveURL(/\/waiting/u);

  return colleague;
}

/** Up to what the list isn't sure of, when there's anything. */
async function pasteList(page: Page, { address, list }: { address: string; list: string }) {
  await page.goto(`/c/${address}/people/add`);
  await page.getByRole("textbox", { name: "Or paste their names" }).fill(list);
  await page.getByRole("button", { name: "Continue" }).click();
}

async function addEveryone(page: Page) {
  await page.getByRole("button", { name: "Add everyone" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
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

test("somebody opens a company, and a colleague comes in by a link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  const colleague = await askByLink({ address, baseURL, browser, page });

  await page.goto(`/c/${address}/people`);
  await page.getByRole("link", { name: "Noah Reyes wants to join" }).click();
  await page.getByRole("button", { name: /^Let in /u }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Maya Torres/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toBeVisible();

  await colleague.goto(`/c/${address}`);

  await expect(colleague.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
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
  const paths = ["/courses", `/people/${randomUUID()}`, "/people/link"];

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
  await pasteList(page, { address, list: `Ivy Stone, ${email}\nDan Cho\nDaniel Cho` });

  await expect(page.getByRole("heading", { name: "Is this the same person?" })).toBeVisible();

  await page.getByRole("radiogroup").getByText("Yes", { exact: true }).click();
  await addEveryone(page);

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Ivy Stone/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Cho/u })).toHaveCount(1);

  const token = await inviteByEmail(email);

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const ivy = await phone.newPage();
  await ivy.goto(`/i/${token}`);

  await expect(ivy.getByRole("heading", { name: "Welcome, Ivy" })).toBeVisible();

  await ivy.getByRole("button", { name: "Start" }).click();

  await expect(ivy.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await ivy.goto(`/i/${token}`);

  await expect(ivy).toHaveURL(new RegExp(`/c/${address}$`, "u"));

  await ivy.getByRole("button", { name: "Ivy Stone, account" }).click();
  await ivy.getByRole("menuitem", { name: "Language" }).click();
  await ivy.getByRole("button", { name: "Español" }).click();

  await expect(ivy).toHaveURL(new RegExp(`/es/c/${address}$`, "u"));

  await ivy.goto(`/en/c/${address}/courses`);

  await expect(ivy).toHaveURL(new RegExp(`/es/c/${address}/courses$`, "u"));
});

test("somebody who waits for a yes comes in by the invitation, and stands in the list once", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { address } = await openPayingCompany({ baseURL, context, page });

  const noah = await askByLink({ address, baseURL, browser, page });

  const email = `noah-${uniqueTag()}@finch.example`;
  await pasteList(page, { address, list: `Noah Reyes, ${email}\nDan Cho` });
  await addEveryone(page);

  await noah.goto(`/i/${await inviteByEmail(email)}`);
  await noah.getByRole("button", { name: "Start" }).click();

  await expect(noah.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Dan Cho/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Noah Reyes wants to join" })).toHaveCount(0);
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

  await page.goto(`/c/${address}/people/link`);
  await page.getByRole("textbox", { name: "How many people will join?" }).fill("9");

  await expect(page.getByText(/^10 people, counting you: \$50 a month/u)).toBeVisible();

  const noah = await askByLink({ address, baseURL, browser, page });

  await expect(page.getByText(/^11 people, counting you: \$55 a month/u)).toBeVisible();

  await page.goto(`/c/${address}/people/waiting`);
  await page.getByRole("button", { name: "Let in Noah Reyes" }).click();

  const plan = page.getByRole("dialog", { name: "Bring your team in" });

  await expect(plan.getByText("$10 a month")).toBeVisible();

  await plan.getByRole("button", { name: "Close" }).click();

  await expect(
    page.getByRole("button", { name: "1 person gets in once your plan starts" }),
  ).toBeVisible();

  await noah.reload();

  await expect(noah.getByRole("heading", { name: `${name} opens soon` })).toBeVisible();
});

test("two quick taps save the company's name and skip nothing after it", async ({
  baseURL,
  browser,
}) => {
  const phone = await browser.newContext({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { height: 844, width: 390 },
  });

  await signInNewPerson({ baseURL, context: phone, name: "Sofia Prado" });
  const page = await phone.newPage();
  await page.goto("/new");
  const none = page.getByRole("button", { name: "We don’t have one" });
  await expectHydrated(none);
  await tapTwice(page, none);

  const asked = page.getByRole("dialog", { name: "Company name" });
  // As fast as somebody types, since a press sooner than they could see the sheet isn't theirs.
  await asked.getByRole("textbox").pressSequentially(`Salon ${uniqueTag()}`, { delay: 40 });
  await tapTwice(page, asked.getByRole("button", { name: "Save" }));

  await expect(asked).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Your company" })).toBeVisible();

  // Long enough for a second tap that got through to open the company.
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  await expect(page).toHaveURL(/\/new$/u);

  // The next tap counts once they've had time to see the page.
  await expect(async () => {
    await page.getByRole("button", { name: "Continue" }).tap({ timeout: 1000 });

    await expect(page).toHaveURL(/people\/add/u, { timeout: 3000 });
  }).toPass();

  // What was asked is done, so going back leads to what it made.
  await page.goBack();

  await expect(page).toHaveURL(/\/c\/[^/]+$/u);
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
  await db.update(tables.users).set({ emailVerified: true }).where(eq(tables.users.email, email));

  const donna = await phone.newPage();
  await donna.goto(`/c/${address}/courses`);

  await expect(donna.getByRole("heading", { name: "Page not found" })).toBeVisible();

  await pasteList(page, { address, list: `Donna Reeve, ${email}\nDan Cho` });
  await addEveryone(page);

  await donna.goto(`/c/${address}/courses`);

  await expect(donna.getByRole("heading", { name: `${name} added you` })).toBeVisible();

  await donna.getByRole("button", { name: "Continue" }).click();

  await expect(donna).toHaveURL(new RegExp(`/c/${address}/courses$`, "u"));
  await expect(donna.getByRole("heading", { level: 1, name: "Courses" })).toBeVisible();
});
