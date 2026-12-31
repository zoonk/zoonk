import { type Page } from "@playwright/test";
import { db, jsonAt } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { openSearchBox } from "./search-box";
import { signInMathTeacher } from "./teacher";

const DAYS_AHEAD = 9;

/** A class ready to plan, open at the hour a teacher would teach it. */
async function openPlan(
  page: Page,
  { day, ...device }: Parameters<typeof signInMathTeacher>[0] & { day?: string },
) {
  const { classSubjectId, itemId } = await signInMathTeacher(device);
  const query = new URLSearchParams({ class: classSubjectId, ...(day && { day }) });
  await page.goto(`/library/${itemId}/plan?${query}`);
  return { itemId };
}

test("a class goes from what's next to paper in four taps, and is there to teach", async ({
  baseURL,
  context,
  page,
}) => {
  await signInMathTeacher({ baseURL, context });

  await page.addInitScript(() => {
    globalThis.print = () => {
      document.documentElement.dataset.printed = "";
    };
  });

  await page.goto("/today");
  await page.getByRole("link", { name: "Library" }).click();

  // Today may list the same topic, when the class meets tomorrow.
  await expect(page.getByRole("heading", { level: 1, name: "Library" })).toBeVisible();

  await page.getByRole("link", { name: /Item 1/u }).click();

  await expect(page.getByRole("heading", { name: "Item 1" })).toBeVisible();

  // Looked at before it's planned, it's for nobody's class yet, so nothing is counted.
  await page.getByRole("link", { name: /Fold and compare/u }).click();

  await expect(page.getByText("In pairs One folds, the other marks.")).toBeVisible();

  await page.getByRole("link", { name: "Item 1" }).click();
  await page.getByRole("link", { name: /^Plan it for/u }).click();
  await page.getByRole("button", { name: "Print" }).click();

  await expect(page.locator("html[data-printed]")).toBeAttached();
  await expect(page.locator("[data-slot=print-area]")).toContainText("Fold the strip.");
  // The plan says what a pair needs, and the paper counts the class's three students.
  await expect(page.locator("[data-slot=print-area]")).toContainText("For each pair × 1");
  await expect(page.locator("[data-slot=print-area]")).toContainText("1 group of 3");

  await page.goto("/plans");
  await page.getByRole("link", { name: /Item 1/u }).click();

  await expect(page.getByText("The activity")).toBeVisible();
});

test("a sentence in the box opens a class's draft, which the teacher saves", async ({
  baseURL,
  context,
  page,
}) => {
  await signInMathTeacher({ baseURL, context });

  const box = await openSearchBox(page);
  await box.fill("plan a lesson about item 1");

  // It comes before every page, so Enter alone opens it.
  await expect(page.getByRole("option").first()).toHaveAccessibleName(/Item 1.*Plan for/u);

  await page.keyboard.press("Enter");

  await expect(page.getByRole("button", { name: /^Save to/u })).toBeVisible();
});

test("a teacher says what's wrong with a class, and our team reads it without a student's name", async ({
  baseURL,
  context,
  page,
}) => {
  const { itemId } = await openPlan(page, { baseURL, context });
  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "Report a problem" }).click();
  await page.getByRole("textbox", { name: "Message" }).fill("Step 2 is wrong. Student 3 saw it.");
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.getByText("Thanks! We got your message.")).toBeVisible();

  const [report] = await db.query.feedback.findMany({
    where: { RAW: (row) => jsonAt(row.context, ["url"]).eq(`/library/${itemId}`) },
  });

  expect(report?.message).toContain("Step 2 is wrong.");
  expect(report?.message).not.toContain("Student");
});

test("a planned class moves to another day with the keyboard alone", async ({
  baseURL,
  context,
  page,
}) => {
  // Every day of its week is still ahead, whatever day the suite runs on.
  const day = new Date(Date.now() + DAYS_AHEAD * MS_PER_DAY)
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);

  await openPlan(page, { baseURL, context, day });
  await page.getByRole("button", { name: /^Save to/u }).click();
  await page.waitForURL("**/plans/**");
  await page.goto(`/week?day=${day}`);
  await page.getByRole("button", { name: "Move a class" }).press("Enter");
  await page.getByRole("button", { name: /Item 1/u }).press("Enter");

  const first = page.getByRole("dialog").getByRole("listitem").getByRole("button").first();
  const name = await first.innerText();
  await first.press("Enter");

  const weekday = name.slice(0, "Mon".length);
  const moved = page.getByRole("link", { name: new RegExp(`^${weekday}.*Item 1`, "u") });

  await page.getByRole("button", { exact: true, name: "Done" }).click();

  await expect(moved).toBeVisible();

  await page.reload();

  await expect(moved).toBeVisible();
});

test("a teacher's own link opens from its step, and comes back after it's taken off", async ({
  baseURL,
  context,
  page,
}) => {
  await openPlan(page, { baseURL, context });
  await page.getByRole("button", { name: /^Save to/u }).click();
  await page.waitForURL("**/plans/**");
  await page.getByRole("button", { name: /The start/u }).click();
  await page.getByRole("button", { name: "Add a link" }).click();
  await page.getByRole("textbox", { name: "Address" }).fill("video.example.com/half-a-pizza");
  await page.getByRole("textbox", { name: "Title" }).fill("Half a pizza");
  await page.getByRole("button", { exact: true, name: "Add" }).click();

  const link = page.getByRole("link", { name: "Half a pizza" });

  await expect(link).toHaveAttribute("href", "https://video.example.com/half-a-pizza");
  await expect(link).toHaveAttribute("target", "_blank");

  await page.getByRole("button", { name: "Remove Half a pizza" }).click();

  await expect(link).toBeHidden();

  await page.getByRole("button", { name: "Undo" }).first().click();

  await expect(link).toBeVisible();
});
