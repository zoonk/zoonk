import { setTimeout as wait } from "node:timers/promises";
import { type BrowserContext, type Page } from "@playwright/test";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { pressLogOut, signInAgain } from "./account";
import { holdUpCards } from "./hold-up-cards";
import { signInTeacher } from "./teacher";

/** A teacher with a class to take attendance of, and what the school has of it so far. */
async function signInToTakeAttendance(device: Parameters<typeof signInTeacher>[0]) {
  const teacher = await signInTeacher(device);

  return {
    ...teacher,
    listMarks: () =>
      asSchool(teacher.schoolId, (client) => client.query.attendanceMarks.findMany()),
  };
}

/**
 * Opens the app, and again with no signal once the phone has what it needs for that, and marks one
 * student as away.
 */
async function markOffline({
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
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
}

/** Whether this device has the day of whoever used it last. */
function hasKeptDay(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const opening = indexedDB.open("zoonk-schools");

        opening.addEventListener("success", () => {
          const database = opening.result;
          const found = database.transaction("kept").objectStore("kept").getKey("day");

          found.addEventListener("success", () => {
            database.close();
            resolve(found.result !== undefined);
          });
        });
      }),
  );
}

/** Marks one student as away while nothing gets to the school, so it's on this device and nowhere else. */
async function leaveUnsent({ classId, page }: { classId: string; page: Page }) {
  await page.route("**/api/attendance", (route) => route.abort());
  await page.goto(`/classes/${classId}/attendance`);
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // The page they left keeps the same words, out of sight.
  await expect(page.getByRole("status").filter({ hasText: "Saved on this device" })).toBeVisible();
}

test("attendance taken with no signal stays on the phone and reaches the school by itself", async ({
  baseURL,
  context,
  page,
}) => {
  const { listMarks } = await signInToTakeAttendance({ baseURL, context });
  await markOffline({ context, page });
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(listMarks()).resolves.toStrictEqual([]);

  await context.setOffline(false);

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
  await expect(page.getByText("Saved on this device")).toBeHidden();
  await expect(page.getByText("2 of 3")).toBeVisible();
});

test("a class says who's here as soon as its attendance is done, and still does when it's opened again", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, listMarks } = await signInToTakeAttendance({ baseURL, context });
  const here = page.getByRole("link", { name: "2 of 3 here" });

  await page.goto(`/classes/${classId}`);
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(here).toBeVisible();
  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);

  await page.reload();

  await expect(here).toBeVisible();
});

test("a teacher's taps stay when the signal comes back in the middle of them", async ({
  baseURL,
  context,
  page,
}) => {
  const { listMarks } = await signInToTakeAttendance({ baseURL, context });
  await markOffline({ context, page });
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

  await markOffline({ context, now, page });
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
  const { classId, email, listMarks } = await signInToTakeAttendance({ baseURL, context });

  await leaveUnsent({ classId, page });
  await page.goto("/today");
  await pressLogOut(page, "Grace Lin");
  await page.getByRole("alertdialog").getByRole("button", { name: "Log out" }).click();

  await expect(page).not.toHaveURL(/\/today$/u);
  await expect(listMarks()).resolves.toStrictEqual([]);

  await page.unroute("**/api/attendance");
  await signInAgain({ baseURL, context, email });
  await page.goto("/today");

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
});

test("another teacher logging out of a shared device neither sees nor sends what the last one left", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, listMarks } = await signInToTakeAttendance({ baseURL, context });
  const sent: string[] = [];
  await leaveUnsent({ classId, page });

  // The device has the first teacher's day until the app says somebody else is signed in.
  await expect.poll(() => hasKeptDay(page)).toBe(true);

  // Their own page would go on trying to send it.
  await page.goto("about:blank");
  await signInTeacher({ baseURL, context });
  await page.unroute("**/api/attendance");
  page.on("request", (request) => sent.push(new URL(request.url()).pathname));

  await page.route("**/api/day", async (route) => {
    await wait(1000);
    await route.continue();
  });

  await page.goto("/today");
  await pressLogOut(page, "Grace Lin");

  await expect(page).not.toHaveURL(/\/today$/u);

  expect(sent).not.toContain("/api/attendance");
  await expect(listMarks()).resolves.toStrictEqual([]);
});

test("a class holds up its cards, and only whoever has none up is away", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, enrollments, listMarks, schoolId } = await signInToTakeAttendance({
    baseURL,
    context,
  });

  await db.update(tables.schools).set({ place: "GB" }).where(eq(tables.schools.id, schoolId));

  // Any side up will do.
  await holdUpCards(page, ["C", "A"]);
  await page.goto(`/classes/${classId}/attendance`);
  await page.getByRole("button", { name: "Use their cards" }).click();

  await expect(page.getByText("1 of 3 away")).toBeVisible();

  await page.getByRole("button", { name: "See who’s away" }).click();

  await expect(page.getByRole("checkbox", { name: "Student 3" })).toBeEnabled();
  await expect(page.getByText("1 of 3 away")).toBeVisible();
  await expect(listMarks()).resolves.toStrictEqual([]);

  await page.getByRole("button", { name: "Done" }).click();

  await expect
    .poll(listMarks)
    .toMatchObject([{ code: "unexcused", enrollmentId: enrollments[2]?.id }]);
});
