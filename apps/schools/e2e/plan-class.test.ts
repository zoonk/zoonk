import { type BrowserContext } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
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

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core's own script wrote it.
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

  await expect(page.getByRole("dialog")).toBeHidden();

  await page.reload();

  const weekday = name.slice(0, "Mon".length);

  await expect(
    page.getByRole("link", { name: new RegExp(`^${weekday}.*Item 1`, "u") }),
  ).toBeVisible();
});
