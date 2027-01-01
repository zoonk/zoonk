import { randomUUID } from "node:crypto";
import { expect, test } from "@zoonk/e2e/fixtures";
import { addDays } from "@zoonk/utils/calendar-day";
import { db, foundRow, tables } from "../../../packages/db/src/index";
import { openOwnCompany } from "./_test-utils/own-company";

test("a role opens beside the settings, keeps the list there and leads back", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const settings = `/c/${company}/settings`;
  const list = page.getByRole("navigation", { name: "Settings" });

  await page.setViewportSize({ height: 900, width: 1440 });
  await page.goto(settings);

  await expect(page.getByRole("heading", { name: "Company" })).toBeVisible();
  await expect(list.getByRole("link", { name: "Company" })).toHaveAttribute("aria-current", "page");

  await list.getByRole("link", { name: "Who does what" }).click();
  await page.getByRole("link", { name: /^Owns it/u }).press("Enter");

  const role = page.getByRole("heading", { name: "Owns it" });

  await expect(role).toBeFocused();
  await expect(page.getByRole("button", { name: "Remove Maya Torres" })).toBeVisible();

  await expect(list.getByRole("link", { name: "Who does what" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.keyboard.press("Escape");

  await expect(page).toHaveURL(new RegExp(`${settings}/roles$`, "u"));
  await expect(list).toBeVisible();
});

test("on a phone the list is the page, and what's picked takes its place", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const list = page.getByRole("navigation", { name: "Settings" });

  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto(`/c/${company}/settings`);

  await expect(page.getByRole("heading", { name: "Company" })).toBeHidden();

  await list.getByRole("link", { name: "Company" }).click();

  await expect(page.getByRole("heading", { name: "Company" })).toBeVisible();
  await expect(list).toBeHidden();

  await page.getByRole("link", { name: "Back to Settings" }).click();

  await expect(list).toBeVisible();
});

test("an owner finds the bill their card didn't pay, and what each part of it came to", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });

  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address: company } }),
  );

  const { id: subscriptionId } = foundRow(
    await db.query.subscriptions.findFirst({ where: { referenceId: organizationId } }),
  );

  const endsAt = addDays(new Date(), -10);

  const { id: periodId } = foundRow(
    await db
      .insert(tables.brandPeriods)
      .values({
        billedAt: endsAt,
        closedAt: endsAt,
        currency: "usd",
        endsAt,
        organizationId,
        personCents: 500,
        settledMicros: 18_400_000n,
        startsAt: addDays(endsAt, -30),
        subscriptionId,
      })
      .returning(),
  );

  const charge = { kind: "ai", occurredAt: addDays(endsAt, -5), organizationId, periodId } as const;

  await db.insert(tables.brandCharges).values([
    { ...charge, amountMicros: 12_000_000n, sourceKey: randomUUID(), work: "newLesson" },
    { ...charge, amountMicros: 6_400_000n, sourceKey: randomUUID(), work: "call" },
  ]);

  await db.insert(tables.brandUnpaidInvoices).values({ periodId, since: endsAt });

  // This month goes on for a few days with a card that failed.
  await db
    .insert(tables.brandPeriods)
    .values({
      currency: "usd",
      endsAt: addDays(endsAt, 30),
      organizationId,
      pauses: [addDays(new Date(), 5)],
      personCents: 500,
      startsAt: endsAt,
      subscriptionId,
    });

  await page.goto(`/c/${company}/settings/billing`);

  await expect(page.getByRole("button", { name: "Update card" })).toBeVisible();

  await page.getByRole("link", { name: /Not paid/u }).click();

  await expect(page.getByRole("link", { name: "Back to Plan and bills" })).toBeVisible();
  await expect(page.getByText("$18.40", { exact: true }).first()).toBeVisible();
});

test("what costs money says so as somebody turns it on, and turning it off takes one press", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const calls = page.getByRole("switch", { name: "Practice by phone" });
  const asked = page.getByRole("alertdialog", { name: "Practice by phone" });

  await page.goto(`/c/${company}/settings/ai`);
  await calls.click();

  await expect(calls).not.toBeChecked();
  await expect(asked).toHaveCount(0);

  await expect
    .poll(() =>
      db.query.teamsCompanies.findFirst({
        columns: { callsOn: true },
        where: { address: company },
      }),
    )
    .toStrictEqual({ callsOn: false });

  await calls.click();

  await expect(asked.getByText(/^About \$0\.\d\d for 4 minutes$/u)).toBeVisible();

  await asked.getByRole("button", { name: "Cancel" }).click();

  await expect(calls).not.toBeChecked();

  await calls.click();
  await asked.getByRole("button", { name: "Turn it on" }).click();

  await expect(calls).toBeChecked();

  await expect
    .poll(() =>
      db.query.teamsCompanies.findFirst({
        columns: { callsOn: true },
        where: { address: company },
      }),
    )
    .toStrictEqual({ callsOn: true });

  const everyone = page.getByRole("radio", { name: "Everyone" });

  await page.goto(`/c/${company}/settings/own-courses`);
  await page.getByRole("radio", { name: "Nobody" }).click();
  await everyone.click();

  await expect(page.getByText(/^A new lesson costs about \$/u)).toBeVisible();
  await expect(everyone).not.toBeChecked();

  await page.getByRole("button", { name: "Let them" }).click();

  await expect(everyone).toBeChecked();
});
