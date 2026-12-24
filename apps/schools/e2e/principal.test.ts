import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInTeacher } from "./teacher";

const NOON = 12;

/** Somewhere it's midday now, so a class that begins at eight is always late with its attendance. */
function getMiddayZone(): string {
  const ahead = NOON - new Date().getUTCHours();
  // These zones count from Greenwich the other way around.
  return `Etc/GMT${ahead > 0 ? `-${ahead}` : `+${-ahead}`}`;
}

test("a principal finds the class that didn't take attendance, and then how many came", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, isPrincipal: true });
  await prisma.school.update({ data: { timeZone: getMiddayZone() }, where: { id: schoolId } });

  await asSchool(schoolId, (db) =>
    db.classSubject.updateMany({
      data: {
        meets: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, ends: "08:50", starts: "08:00" })),
      },
      where: { classId },
    }),
  );

  await page.goto("/today");

  await expect(page.getByRole("heading", { name: "Attendance not taken" })).toBeVisible();
  await expect(page.getByText("Nothing waiting for you")).toBeHidden();

  await page.getByRole("link", { name: "Open: Attendance not taken" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.goto("/today");

  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(page.getByText("here, in the one class counted so far")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Attendance not taken" })).toBeHidden();
});
