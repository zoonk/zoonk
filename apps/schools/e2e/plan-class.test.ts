import { type BrowserContext } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { type writeItems } from "../../../packages/core/src/schools/_test-utils/written-item";
import { runInCore } from "./school";
import { signInTeacher } from "./teacher";

const DAYS_AHEAD = 9;

/** A teacher whose class has math every day at 7:30, from a curriculum with a class ready for its first topic. */
async function signInMathTeacher(input: { baseURL: string | undefined; context: BrowserContext }) {
  const [{ classSubjectId, schoolId }, written] = await Promise.all([
    signInTeacher(input),
    runInCore("write-curriculum.ts", null),
  ]);

  const { curriculum, first } = JSON.parse(written) as Awaited<ReturnType<typeof writeItems>>;

  await asSchool(schoolId, (db) =>
    db.classSubject.update({
      data: {
        grades: [{ curriculum, grade: "6" }],
        meets: Array.from({ length: DAYS_PER_WEEK }, (_, day) => ({
          day: day + 1,
          ends: "08:20",
          starts: "07:30",
        })),
      },
      where: { id: classSubjectId },
    }),
  );

  return { classSubjectId, itemId: first };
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
  await page.getByRole("link", { name: /Item 1/u }).click();

  await expect(page.getByRole("heading", { name: "Item 1" })).toBeVisible();

  await page.getByRole("link", { name: /^Plan it for/u }).click();
  await page.getByRole("button", { name: "Print" }).click();

  await expect(page.locator("html[data-printed]")).toBeAttached();
  await expect(page.locator("[data-slot=print-area]")).toContainText("Fold the strip.");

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

  await page.goto("/classes");
  await expectHydrated(page.getByRole("button", { name: "Search or ask…" }));
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search or ask" }).fill("plan a lesson about item 1");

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
  const { classSubjectId, itemId } = await signInMathTeacher({ baseURL, context });

  await page.goto(`/library/${itemId}/plan?class=${classSubjectId}`);
  await page.getByRole("button", { name: "Screen options" }).click();
  await page.getByRole("menuitem", { name: "Report a problem" }).click();
  await page.getByRole("textbox", { name: "Message" }).fill("Step 2 is wrong. Student 3 saw it.");
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.getByText("Thanks! We got your message.")).toBeVisible();

  const [report] = await prisma.feedback.findMany({
    where: { context: { equals: `/library/${itemId}`, path: ["url"] } },
  });

  expect(report?.message).toContain("Step 2 is wrong.");
  expect(report?.message).not.toContain("Student");
});

test("a planned class moves to another day with the keyboard alone", async ({
  baseURL,
  context,
  page,
}) => {
  const { classSubjectId, itemId } = await signInMathTeacher({ baseURL, context });

  // Every day of its week is still ahead, whatever day the suite runs on.
  const day = new Date(Date.now() + DAYS_AHEAD * MS_PER_DAY)
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);

  await page.goto(`/library/${itemId}/plan?class=${classSubjectId}&day=${day}`);
  await page.getByRole("button", { name: /^Save to/u }).click();
  await page.waitForURL("**/plans/**");
  await page.goto(`/week?day=${day}`);
  await page.getByRole("button", { name: "Move Item 1" }).press("Enter");

  const first = page.getByRole("dialog").getByRole("listitem").getByRole("button").first();
  const name = await first.innerText();
  await first.press("Enter");

  const weekday = name.slice(0, "Mon".length);
  const moved = page.getByRole("link", { name: new RegExp(`^${weekday}.*Item 1`, "u") });

  await expect(moved).toBeVisible();

  await page.reload();

  await expect(moved).toBeVisible();
});

test("a teacher's own link opens from its step, and comes back after it's taken off", async ({
  baseURL,
  context,
  page,
}) => {
  const { classSubjectId, itemId } = await signInMathTeacher({ baseURL, context });

  await page.goto(`/library/${itemId}/plan?class=${classSubjectId}`);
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
