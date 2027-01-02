import { db, eq, tables } from "@zoonk/db";
import { writeBlob } from "@zoonk/e2e/blob-store";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { seededClassId, seededId } from "../../../packages/core/src/schools/seed/seeded-ids";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

test("whoever handles the money sees what was agreed, what's late and the signed contract, and a teacher sees none of it", async ({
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

  const schoolId = await makeSchool({
    classes: [SIXTH_GRADE],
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

  // Whoever only pays lands on what's paid, and has no other page to look for it in.
  await page.goto("/today");

  const main = page.getByRole("main");

  await expect(main.getByText("$4,800").first()).toBeVisible();
  await expect(main.getByText("Contract for 400 students")).toBeVisible();
  await expect(main.getByText("Overdue")).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);

  await expect(main.getByRole("heading", { exact: true, level: 1, name: "Plan" })).toBeVisible();

  await expect(page.getByRole("link", { exact: true, name: "Today" })).toHaveCount(0);

  await main.getByText("Compare plans", { exact: true }).click();

  await expect(main.getByRole("heading", { name: "School and lessons" })).toBeVisible();
  await expect(main.getByText("$3 a month for everything").filter({ visible: true })).toBeVisible();

  const teacherPage = await teacher.newPage();
  await teacherPage.goto("/settings/contract");

  await expect(teacherPage.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(teacherPage.getByRole("button", { name: /Riverbend School/u })).toBeVisible();
  await expect(teacherPage.getByText("$4,800")).toHaveCount(0);

  const pathname = `contracts/${uniqueTag()}.pdf`;
  await writeBlob({ body: Buffer.from("Signed"), contentType: "application/pdf", pathname });

  await db
    .update(tables.organizationContracts)
    .set({ fileName: "Riverbend.pdf", fileUrl: pathname })
    .where(eq(tables.organizationContracts.organizationId, schoolId));

  await page.reload();
  const file = main.getByRole("link", { name: "Signed contract" });
  const [download] = await Promise.all([page.waitForEvent("download"), file.click()]);

  expect(download.suggestedFilename()).toBe("Riverbend.pdf");

  const refused = await teacherPage.request.get((await file.getAttribute("href")) ?? "");

  expect(refused.status()).toBe(404);

  await teacher.close();
});

test("a school in its trial sees both plans, and one that picked School has no lessons anywhere", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });
  const key = uniqueTag();

  await makeSchool({
    classes: [SIXTH_GRADE],
    contract: { endsOn: "2099-12-31", plan: "schoolAndLessons", startsOn: "2020-01-01" },
    key,
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }],
  });

  await page.goto("/settings/contract");

  await expect(page.getByText(/^left in your trial, until/u)).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay by card" })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Library" })).toBeVisible();

  await db
    .update(tables.subscriptions)
    .set({ plan: "school", status: "active" })
    .where(eq(tables.subscriptions.referenceId, seededId(key, "school")));

  await page.goto(`/classes/${seededClassId(key, SIXTH_GRADE.name)}`);

  await page.getByRole("button", { name: "Screen options" }).click();

  await expect(page.getByRole("menuitem", { name: "New test" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Give work" })).toHaveCount(0);

  await page.keyboard.press("Escape");

  await expect(page.getByRole("link", { name: "Library" })).toHaveCount(0);

  await page.goto("/library");

  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("a town that wants to talk waits for our team, with what it said", async ({ page }) => {
  const network = `Alder County ${uniqueTag()}`;

  await page.goto("/towns");
  await page.getByRole("link", { name: "Talk to us" }).first().click();
  await page.getByLabel("Town, district or network").fill(network);
  await page.getByLabel("Your name").fill("Rosa Teixeira");
  await page.getByLabel("Email").fill(`${uniqueTag()}@zoonk.test`);
  await page.getByLabel("What you need (optional)").fill("9 schools, about 1,900 students.");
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
