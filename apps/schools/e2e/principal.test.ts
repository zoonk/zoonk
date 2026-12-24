import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { skillFixture } from "../../../packages/testing/src/fixtures/skills";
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

  // The phone keeps it first and sends it on, so leaving at once would only find it later.
  await expect
    .poll(() => asSchool(schoolId, (db) => db.attendanceRoll.count({ where: { classId } })))
    .toBe(1);

  await page.goto("/today");

  await expect(page.getByText("2 of 3")).toBeVisible();
  await expect(page.getByText("here, in the one class counted so far")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Attendance not taken" })).toBeHidden();
});

test("a principal opens the school's results, from the picture to who needs a hand", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({
    baseURL,
    context,
    isPrincipal: true,
    students: 5,
  });

  const skill = await skillFixture();

  await asSchool(schoolId, async (db) => {
    const subject = await db.classSubject.findFirstOrThrow({ where: { classId } });
    const people = await db.enrollment.findMany({ orderBy: { number: "asc" }, where: { classId } });

    const { id: assignmentId } = await db.assignment.create({
      data: { classId, classSubjectId: subject.id, content: {}, kind: "lesson", title: "Practice" },
    });

    const works = await db.work.createManyAndReturn({
      data: people.map(({ id, personId }) => ({
        assignmentId,
        classId,
        enrollmentId: id,
        personId,
      })),
    });

    // Two questions each, and only the first student got them wrong.
    await db.workAnswer.createMany({
      data: works.flatMap(({ enrollmentId, id, personId }) =>
        ["one", "two"].map((questionKey) => ({
          answeredAt: new Date(),
          assignmentId,
          personId,
          questionKey,
          skillId: skill.id,
          submissionId: randomUUID(),
          verdict: enrollmentId === people[0]?.id ? ("wrong" as const) : ("right" as const),
          via: "screen" as const,
          workId: id,
        })),
      ),
    });
  });

  await page.goto("/today");
  await page.getByRole("link", { name: "Results" }).click();
  await page.getByRole("link", { name: /80%/u }).click();
  await page.getByRole("link", { name: skill.name }).click();

  await expect(page.getByRole("heading", { name: "Got half or more wrong" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Student 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Student 2" })).toBeHidden();
});
