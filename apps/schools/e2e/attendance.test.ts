import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { holdUpCards } from "./hold-up-cards";
import { signInTeacher } from "./teacher";

test("attendance taken with no signal stays on the phone and reaches the school by itself", async ({
  baseURL,
  context,
  page,
}) => {
  const { schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (db) => db.attendanceMark.findMany());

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
  await page.reload();
  await page.getByRole("link", { name: "Take attendance" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(page.getByText("Saved on this phone")).toBeVisible();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(listMarks()).resolves.toStrictEqual([]);

  await context.setOffline(false);

  await expect.poll(listMarks).toMatchObject([{ code: "unexcused" }]);
  await expect(page.getByText("Saved on this phone")).toBeHidden();
  await expect(page.getByText("2 of 3")).toBeVisible();
});

test("a class holds up its cards, and only whoever has none up is missing", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, enrollments, schoolId } = await signInTeacher({ baseURL, context });
  const listMarks = () => asSchool(schoolId, (db) => db.attendanceMark.findMany());

  await prisma.school.update({ data: { place: "GB" }, where: { id: schoolId } });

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
