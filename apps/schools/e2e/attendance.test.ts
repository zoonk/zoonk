import { type BrowserContext, type Page } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInAgain } from "./account";
import { holdUpCards } from "./hold-up-cards";
import { signInTeacher } from "./teacher";

/** Opens the app, and again with no signal once the phone has what it needs for that. */
async function loseSignal({
  context,
  now,
  page,
}: {
  context: BrowserContext;
  /** When it's opened again. Right away when it's left out. */
  now?: Date;
  page: Page;
}) {
  await page.goto("/today");

  await expect(page.getByRole("link", { name: "Take attendance" })).toBeVisible();

  // The phone keeps the day and the app's own files once the page is idle.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const cache = await caches.open("zoonk-schools-app");
        return Boolean(await cache.match("/offline"));
      }),
    )
    .toBe(true);

  await context.setOffline(true);

  if (now) {
    await page.clock.setFixedTime(now);
  }

  await page.reload();
}

test("attendance taken with no signal stays on the phone and reaches the school by itself", async ({
  baseURL,
  context,
  page,
}) => {
  const { schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (client) => client.query.attendanceMarks.findMany());

  await loseSignal({ context, page });
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(listMarks()).resolves.toStrictEqual([]);

  await context.setOffline(false);

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
  await expect(page.getByText("Saved on this device")).toBeHidden();
  await expect(page.getByText("2 of 3")).toBeVisible();
});

test("a teacher's taps stay when the signal comes back in the middle of them", async ({
  baseURL,
  context,
  page,
}) => {
  const { schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (client) => client.query.attendanceMarks.findMany());

  await loseSignal({ context, page });
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await context.setOffline(false);
  await page.evaluate(() => fetch("/api/release", { cache: "no-store" }).then(() => null));

  await expect(page.getByRole("checkbox", { name: "Student 2" })).toBeChecked();

  await page.getByRole("button", { name: "Done" }).click();

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
});

test("a phone with no signal the next morning takes that day's attendance, and not the day before's", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context });
  const now = new Date(Date.now() + MS_PER_DAY);

  await loseSignal({ context, now, page });
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("2 of 3")).toBeVisible();

  const sending = page.waitForRequest("**/api/attendance");
  await context.setOffline(false);
  const sent = await sending;

  expect(sent.postDataJSON()).toMatchObject({
    input: { day: getIsoDay({ now, timeZone: "America/Los_Angeles" }) },
  });
});

test("attendance that isn't sent outlives its teacher logging out, and goes once they're back", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, email, schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (client) => client.query.attendanceMarks.findMany());

  await page.route("**/api/attendance", (route) => route.abort());
  await page.goto(`/classes/${classId}/attendance`);
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // The page they left keeps the same words, out of sight.
  await expect(page.getByRole("status").filter({ hasText: "Saved on this device" })).toBeVisible();

  await page.goto("/today");
  await page.getByRole("button", { name: "Grace Lin" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Log out" }).click();

  await expect(page).not.toHaveURL(/\/today$/u);
  await expect(listMarks()).resolves.toStrictEqual([]);

  await page.unroute("**/api/attendance");
  await signInAgain({ baseURL, context, email });
  await page.goto("/today");

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
});

test("a class holds up its cards, and only whoever has none up is missing", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (client) => client.query.attendanceMarks.findMany());

  await db.update(tables.schools).set({ place: "GB" }).where(eq(tables.schools.id, schoolId));

  // Any side up will do.
  await holdUpCards(page, ["C", "A"]);
  await page.goto(`/classes/${classId}/attendance`);
  await page.getByRole("button", { name: "Use their cards" }).click();

  await expect(page.getByText("2 of 3")).toBeVisible();

  await page.getByRole("button", { name: "See who’s missing" }).click();

  await expect(page.getByRole("checkbox", { name: "Student 3" })).toBeEnabled();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(listMarks()).resolves.toStrictEqual([]);

  await page.getByRole("button", { name: "Done" }).click();

  await expect
    .poll(listMarks)
    .toMatchObject([{ code: "unexcused", enrollmentId: enrollments[2]?.id }]);
});
