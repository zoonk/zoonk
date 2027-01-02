import { type Page } from "@playwright/test";
import { db, jsonAt, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { toInstant } from "../../../packages/core/src/schools/day/school-time";
import { openSearchBox } from "./search-box";
import { changeSubject, signInMathTeacher, signInTeacher } from "./teacher";

const DAYS_AHEAD = 9;

/** A topic just put on a class's calendar, with its plan open. */
async function openPlan(
  page: Page,
  { day, ...device }: Parameters<typeof signInMathTeacher>[0] & { day?: string },
) {
  const { classSubjectId, itemId } = await signInMathTeacher(device);
  const query = new URLSearchParams({ class: classSubjectId, ...(day && { day }) });
  await page.goto(`/library/${itemId}/plan?${query}`);
  await page.getByRole("button", { name: /^Use it with/u }).click();
  await page.waitForURL("**/plans/**");
  return { itemId };
}

test("a topic stays with the chosen grade through its activity and onto the calendar", async ({
  baseURL,
  context,
  page,
}) => {
  const { classSubjectId, itemId, schoolId } = await signInMathTeacher({ baseURL, context });

  await asSchool(schoolId, async (client) => {
    await client.update(tables.schoolClasses).set({ gradeKeys: ["5", "6"] });
  });

  const day = new Date(Date.now() + DAYS_AHEAD * MS_PER_DAY)
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);

  const query = new URLSearchParams({ class: classSubjectId, day, grade: "6", slot: "1" });
  await page.goto(`/library/${itemId}?${query}`);
  await page.getByRole("link", { name: /^Class activity/u }).click();
  await page.getByRole("link", { name: "Item 1" }).click();

  await expect(page).toHaveURL((url) =>
    [...query].every(([key, value]) => url.searchParams.get(key) === value),
  );

  await page.getByRole("button", { name: /^Use it with/u }).click();
  await page.waitForURL("**/plans/**");

  const planned = await asSchool(schoolId, (client) =>
    client.query.classSessions.findMany({
      columns: { classSubjectId: true, day: true, gradeKey: true, slot: true },
    }),
  );

  expect(planned).toStrictEqual([{ classSubjectId, day: new Date(day), gradeKey: "6", slot: 1 }]);
});

test("a class goes from what's next to paper in five taps, and is there to teach", async ({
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
  await page.getByRole("link", { name: /^Class activity/u }).click();

  await expect(page.getByText("In pairs One folds, the other marks.")).toBeVisible();

  await page.getByRole("link", { name: "Item 1" }).click();
  await page.getByRole("button", { name: /^Use it with/u }).click();
  await page.waitForURL("**/plans/**");
  await page.getByRole("button", { name: "Print" }).click();

  await expect(page.locator("html[data-printed]")).toBeAttached();
  await expect(page.locator("[data-slot=print-area]")).toContainText("Fold the strip.");
  // The plan says what a pair needs, and the paper counts the class's three students.
  await expect(page.locator("[data-slot=print-area]")).toContainText("For each pair × 1");
  await expect(page.locator("[data-slot=print-area]")).toContainText("1 group of 3");

  await page.goto("/plans");
  await page.getByRole("link", { name: /Item 1/u }).click();

  await expect(page.getByText("The activity")).toBeVisible();

  // Its first step is one page, with what to say behind a press.
  await page.goto(`${page.url()}/teach`);

  await expect(page.getByRole("heading", { level: 1, name: "The start" })).toBeVisible();

  await page.getByRole("button", { name: "What to say" }).click();

  await expect(page.getByRole("dialog").getByText("Hands go up.")).toBeVisible();
});

test("a teacher puts their own words on a class's calendar, and finds their plan again", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, classSubjectId } = await signInMathTeacher({ baseURL, context });
  await page.goto(`/classes/${classId}?subject=${classSubjectId}`);
  await page.getByRole("link", { exact: true, name: "Plan" }).click();

  await expect(page).toHaveURL((url) => url.searchParams.get("subject") === classSubjectId);

  await page.getByRole("link", { name: "Another topic" }).click();
  await page.getByRole("textbox", { name: "A topic or your own words" }).fill("Trip to the river");
  await page.getByRole("button", { name: "Plan it" }).click();
  await page.waitForURL(/\/plans\/[\da-f-]{36}$/u);

  await expect(page.getByRole("heading", { level: 1, name: "Trip to the river" })).toBeVisible();

  const planUrl = page.url();
  await page.goto(`${planUrl}/teach`);

  await expect(page).toHaveURL(planUrl);

  const plan = page.getByRole("textbox", { name: "Write your plan" });
  const other = await context.newPage();
  await other.goto(page.url());
  const stale = other.getByRole("textbox", { name: "Write your plan" });
  await stale.fill("Meet at school.");

  const held = Promise.withResolvers<null>();

  await page.route("**/plans/*", async (route) => {
    if (route.request().method() === "POST") {
      await held.promise;
    }

    await route.fallback();
  });

  const sent = page.waitForRequest((request) => request.method() === "POST");
  await plan.fill("Leave at 9:10.");
  await plan.blur();
  await sent;
  await plan.fill("Leave at 9:10. Bring lunch.");
  await plan.blur();
  const second = page.waitForRequest((request) => request.method() === "POST");
  held.resolve(null);
  await second;

  await expect(plan).toHaveAttribute("aria-busy", "false");
  await expect(plan).toHaveValue("Leave at 9:10. Bring lunch.");

  await stale.blur();

  await expect(other.getByText("Leave at 9:10. Bring lunch.")).toBeVisible();
  await expect(stale).toHaveValue("Meet at school.");

  await other.getByRole("button", { exact: true, name: "Use it" }).click();

  await expect(stale).toHaveValue("Leave at 9:10. Bring lunch.");

  await other.close();
  await page.goto(`/classes/${classId}/plan`);
  await page.getByRole("link", { name: /Trip to the river/u }).click();

  await expect(page.getByRole("textbox", { name: "Write your plan" })).toHaveValue(
    "Leave at 9:10. Bring lunch.",
  );
});

test("a sentence in the box opens the topic for its class, ready to use", async ({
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

  await expect(page.getByRole("button", { name: /^Use it with/u })).toBeVisible();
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

  await page
    .getByRole("region", { name: "Notifications" })
    .getByRole("button", { name: "Undo" })
    .click();

  await expect(link).toBeVisible();
});

test("a note about a class stays while it's written, though the class ends, and goes with the answer", async ({
  baseURL,
  context,
  page,
}) => {
  const teacher = await signInTeacher({ baseURL, context });
  const { classId, schoolId } = teacher;
  const timeZone = "America/Los_Angeles";
  const day = getIsoDay({ now: new Date(), timeZone });

  await changeSubject(teacher, {
    meets: Array.from({ length: DAYS_PER_WEEK }, (_, index) => ({
      day: index + 1,
      ends: "09:50",
      starts: "09:00",
    })),
  });

  await page.clock.install({ time: toInstant({ day, time: "09:45", timeZone }) });
  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByRole("link", { name: "3 of 3 here" })).toBeVisible();

  const note = page.getByRole("textbox", { name: "For next class" });

  await page.getByRole("button", { name: "Note" }).click();
  await note.fill("Stopped at exercise 4");
  await page.clock.fastForward("10:00");

  await expect(note).toHaveValue("Stopped at exercise 4");

  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Yes" }).click();

  await expect
    .poll(() =>
      asSchool(schoolId, (client) =>
        client.query.classSessions.findMany({ columns: { note: true, state: true } }),
      ),
    )
    .toStrictEqual([{ note: "Stopped at exercise 4", state: "taught" }]);
});
