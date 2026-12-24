import { createHash, randomBytes } from "node:crypto";
import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

test.use({ viewport: { height: 844, width: 390 } });

/** From the company's address to its first day, which is how each of these starts. */
async function openCompany(page: Page): Promise<{ address: string; name: string }> {
  const name = `Finch ${uniqueTag()}`;

  // Nobody has this address, so it asks for the name instead of reading a site.
  await page.getByRole("textbox").fill("finch.invalid");
  await page.getByRole("button", { name: "Continue" }).click();

  const asked = page.getByRole("dialog", { name: "Company name" });
  await asked.getByRole("textbox").fill(name);
  await asked.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Bring your people" })).toBeVisible();

  await page.getByRole("link", { name: "Later" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `${name} is open` })).toBeVisible();

  return { address: new URL(page.url()).pathname.split("/").at(-1) ?? "", name };
}

test("somebody opens a company from the first page, and a colleague comes in by a link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await page.goto("/");

  // The page ends with the same box.
  await page
    .getByRole("textbox", { name: "Our team needs" })
    .first()
    .fill("to calm angry customers");

  await page.getByRole("button", { name: "See it" }).first().click();

  // Signing in happens at our other app, and brings them back to this same address.
  await expect(page.getByRole("link", { name: "Continue" })).toBeVisible();

  await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  await page.reload();

  const { address, name } = await openCompany(page);

  await expect(
    page.getByRole("heading", { name: "Your team needs to calm angry customers" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Get it ready" }).click();

  await expect(page.getByRole("textbox", { name: "Our team needs to" })).toHaveValue(
    "calm angry customers",
  );

  await startPaying(name);

  await page.goto(`/c/${address}/people/link`);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByText(/\/j\//u).innerText();

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  await signInNewPerson({ baseURL, context: phone, name: "Noah Reyes" });
  const colleague = await phone.newPage();
  await colleague.goto(new URL(/https?:\/\/\S+/u.exec(link)?.[0] ?? "").pathname);
  await colleague.getByRole("button", { name: "Ask to join" }).click();

  await expect(colleague).toHaveURL(/\/waiting/u);

  await page.goto(`/c/${address}/people`);
  await page.getByRole("link", { name: "Noah Reyes wants to join" }).click();
  await page.getByRole("button", { name: "Let them in" }).click();

  await expect(page.getByText("Nobody is waiting")).toBeVisible();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Maya Torres/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Noah Reyes/u })).toBeVisible();

  await colleague.goto(`/c/${address}`);

  await expect(colleague.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  // Whoever runs it is the only one who sees the list.
  await expect(colleague.getByRole("link", { name: "People" })).toHaveCount(0);
});

test("a pasted list brings everybody at once, and one of them comes in by their invitation", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  await page.goto("/new");
  const { address, name } = await openCompany(page);
  await startPaying(name);

  const email = `ivy-${uniqueTag()}@finch.example`;
  await page.goto(`/c/${address}/people/add`);

  await page
    .getByRole("textbox", { name: "Or paste their names" })
    .fill(`Ivy Stone, ${email}\nDan Cho\nDaniel Cho`);

  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Is this the same person?" })).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Yes" }).click();
  await page.getByRole("button", { name: "Add everyone" }).click();

  await expect(page.getByRole("heading", { level: 1, name: /is open$/u })).toBeVisible();

  await page.goto(`/c/${address}/people`);

  await expect(page.getByRole("link", { name: /Ivy Stone/u })).toBeVisible();
  await expect(page.getByRole("link", { name: /Cho/u })).toHaveCount(1);

  // What the email that leaves carries.
  const token = randomBytes(32).toString("base64url");

  await prisma.teamsPerson.updateMany({
    data: {
      inviteDigest: createHash("sha256").update(token).digest("hex"),
      inviteEndsAt: new Date("2099-01-01"),
    },
    where: { email },
  });

  const phone = await browser.newContext({ viewport: { height: 844, width: 390 } });
  const ivy = await phone.newPage();
  await ivy.goto(`/i/${token}`);

  await expect(ivy.getByRole("heading", { name: "Welcome, Ivy" })).toBeVisible();

  await ivy.getByRole("button", { name: "Open it" }).click();

  await expect(ivy.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  // The email is how many people come back.
  await ivy.goto(`/i/${token}`);

  await expect(ivy).toHaveURL(new RegExp(`/c/${address}$`, "u"));
});
