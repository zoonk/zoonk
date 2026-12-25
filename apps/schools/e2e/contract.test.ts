import { db, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { signInNewPerson } from "./account";
import { makeSchool } from "./school";

const HOUR_MS = 3_600_000;

test("whoever handles the money sees what was agreed and what's late, and a teacher sees neither", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Fay Ortiz" });
  const teacher = await browser.newContext({ baseURL });

  const { email: teacherEmail } = await signInNewPerson({
    baseURL,
    context: teacher,
    name: "Grace Lin",
  });

  await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    contract: {
      endsOn: "2099-12-31",
      people: 400,
      plan: "school",
      price: {
        amount: 480_000,
        currency: "USD",
        payEveryMonths: null,
        payHow: "check",
        unit: "everyone",
      },
      startsOn: "2020-01-01",
    },
    name: "Riverbend School",
    staff: [
      { email, name: ["Fay", "Ortiz"], role: "finance" },
      { email: teacherEmail, name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" },
    ],
  });

  await page.goto("/today");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("main").getByRole("link", { name: "Plan and billing" }).click();

  const main = page.getByRole("main");

  await expect(main.getByText("$4,800").first()).toBeVisible();
  await expect(main.getByText("1 of 400")).toBeVisible();
  await expect(main.getByText("Overdue")).toBeVisible();

  // Settings, hidden under this page, has the same line after the plan's name.
  await expect(
    main.getByText("Lessons students do on their own aren’t in it.", { exact: true }),
  ).toBeVisible();

  const teacherPage = await teacher.newPage();
  await teacherPage.goto("/settings/contract");

  await expect(teacherPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(teacherPage.getByRole("button", { name: /Riverbend School/u })).toBeVisible();
  await expect(teacherPage.getByText("$4,800")).toHaveCount(0);

  await teacher.close();
});

test("a school that never had a plan starts its trial from Today, and what a plan opens is there", async ({
  baseURL,
  context,
  page,
}) => {
  const { email, id: userId } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });

  await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    contract: null,
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  // Who they are was just checked, as after a code by email.
  const { id: sessionId } = foundRow(await db.query.sessions.findFirst({ where: { userId } }));

  await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + HOUR_MS),
      identifier: `school-second-step:${sessionId}`,
      value: userId,
    });

  await page.goto("/today");

  await expect(page.getByRole("heading", { name: "Try everything for 60 days" })).toBeVisible();

  await page.getByRole("link", { exact: true, name: "See" }).click();
  await page.getByRole("button", { name: "Start today" }).click();

  await expect(page.getByText(/^left in your trial, until/u)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay for a year" })).toBeVisible();

  await page.getByRole("link", { name: "Today" }).click();

  await expect(page.getByRole("heading", { name: "Try everything for 60 days" })).toHaveCount(0);
});

test("a town that wants to talk waits for our team, with what it said", async ({ page }) => {
  const network = `Alder County ${uniqueTag()}`;

  await page.goto("/towns");
  await page.getByRole("link", { name: "Talk to us" }).first().click();
  await page.getByLabel("Town, district or network").fill(network);
  await page.getByLabel("Your name").fill("Rosa Teixeira");
  await page.getByLabel("Email").fill(`${uniqueTag()}@zoonk.test`);
  await page.getByLabel("Your schools (optional)").fill("9 schools, about 1,900 students.");
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Thank you" })).toBeVisible();

  await expect(
    db.query.organizationContracts.findMany({ where: { askedFor: { like: `${network}%` } } }),
  ).resolves.toMatchObject([
    {
      askedFor: `${network}\n9 schools, about 1,900 students.`,
      contactName: "Rosa Teixeira",
      organizationId: null,
      state: "asked",
    },
  ]);
});
