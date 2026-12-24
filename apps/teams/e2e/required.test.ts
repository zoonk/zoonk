import { type BrowserContext } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { prisma } from "../../../packages/db/src/index";
import { signInNewPerson } from "./account";
import { startPaying } from "./paying";

const FIRST_DAY = new Date("2026-03-02");

/** A shop in Syracuse that somebody runs, with a colleague who drives the forklift. */
async function openShop({
  baseURL,
  context,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
}): Promise<string> {
  const email = await signInNewPerson({ baseURL, context, name: "Maya Torres" });
  const user = await prisma.user.findUniqueOrThrow({ select: { id: true }, where: { email } });
  const address = `finch-${uniqueTag()}`;
  const joined = { approvedAt: FIRST_DAY, firstDay: FIRST_DAY };

  const { id: organizationId } = await prisma.organization.create({
    data: { kind: "teams", name: address, slug: address },
  });

  await prisma.teamsCompany.create({
    data: {
      address,
      country: "US",
      languages: ["en"],
      organizationId,
      region: "NY",
      timeZone: "America/New_York",
    },
  });

  const people = await prisma.teamsPerson.createManyAndReturn({
    data: [
      { ...joined, email, name: "Maya Torres", organizationId, role: "owns", userId: user.id },
      { ...joined, email: `carla-${address}@finch.example`, name: "Carla Mendes", organizationId },
    ],
  });

  await prisma.teamsStay.createMany({
    data: people.map(({ id: personId }) => ({ fromDay: FIRST_DAY, organizationId, personId })),
  });

  await startPaying(address);
  return address;
}

test("a company sets up what a law asks, corrects a record and hands an inspector one link", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const address = await openShop({ baseURL, context });
  const required = `/c/${address}/required`;

  await page.goto(`${required}/law/us-forklifts`);
  await page.getByRole("button", { name: "Set it up" }).click();
  await page.getByRole("link", { name: "Record who was taught in person" }).click();
  await page.getByLabel("Where").fill("Syracuse warehouse");
  await page.getByLabel("Taught by").fill("Raymond Cole");
  await page.getByRole("button", { name: "Somebody else" }).click();
  await page.getByRole("button", { name: "Carla Mendes" }).click();
  await page.getByRole("button", { name: "Record 1 person" }).click();

  await expect(page.getByText("1 of 1 person")).toBeVisible();

  // Last year's list, as anybody pastes one, with nothing over it.
  await page.goto(`${required}/past`);

  await page
    .getByRole("textbox", { name: "Or paste it" })
    .fill("Maya Torres, Forklifts, 2025-11-04");

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Add them" }).click();

  await expect(page.getByText("2 of 2")).toBeVisible();

  // It's found again to be taken back.
  await page.goto(`${required}/past`);
  await page.getByRole("link", { name: "Pasted list" }).click();

  await expect(page.getByRole("button", { name: "Take this list back" })).toBeVisible();

  await page.goto(`${required}/inspector`);

  await expect(page.getByRole("row", { name: /Maya Torres/u })).toBeVisible();

  await page.getByRole("button", { name: "Correct Carla Mendes’s record" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Carla M. Mendes");
  await sheet.getByLabel("What was wrong?").fill("Her whole name");
  await sheet.getByRole("button", { name: "Correct it" }).click();

  await expect(page.getByText("Corrected: Her whole name")).toBeVisible();

  await page.getByRole("button", { name: "Share for 7 days" }).click();
  const link = await page.getByText(/\/inspect\//u).innerText();
  const path = new URL(link).pathname;

  // Whoever has the link has no account, and says who they are before anything shows.
  const outside = await browser.newContext();
  const inspector = await outside.newPage();
  await inspector.goto(path);

  await expect(inspector.getByText("Carla M. Mendes")).toHaveCount(0);

  await inspector.getByLabel("Your name").fill("Ines Duarte");
  await inspector.getByRole("button", { name: "See the records" }).click();

  await expect(inspector.getByRole("row", { name: /Carla M. Mendes/u })).toBeVisible();
  await expect(inspector.getByRole("button", { name: /^Correct/u })).toHaveCount(0);

  await page.reload();

  await expect(page.getByText(/Opened by Ines Duarte/u)).toBeVisible();

  await page.getByRole("button", { name: "Stop it" }).click();

  await expect(page.getByText("Ended")).toBeVisible();

  await inspector.reload();

  await expect(inspector.getByText("Carla M. Mendes")).toHaveCount(0);
});
