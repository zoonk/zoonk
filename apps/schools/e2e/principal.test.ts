import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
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

test("a principal finds the class that didn't take attendance, and then who nobody explained", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, isPrincipal: true });

  await db
    .update(tables.schools)
    .set({ timeZone: getMiddayZone() })
    .where(eq(tables.schools.id, schoolId));

  await asSchool(schoolId, (client) =>
    client
      .update(tables.classSubjects)
      .set({ meets: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, ends: "08:50", starts: "08:00" })) })
      .where(eq(tables.classSubjects.classId, classId)),
  );

  await page.goto("/today");

  const main = page.getByRole("main");

  await main.getByRole("link", { exact: true, name: "6A, attendance not taken" }).click();
  await page.getByRole("checkbox", { name: "Student 2" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // The phone keeps it first and sends it on, so leaving at once would only find it later.
  await expect
    .poll(() =>
      asSchool(schoolId, (client) =>
        client.$count(tables.attendanceRolls, eq(tables.attendanceRolls.classId, classId)),
      ),
    )
    .toBe(1);

  await page.goto("/today");

  await expect(main.getByText("2 of 3 here")).toBeVisible();

  await main.getByRole("link", { name: "Find out" }).click();

  await expect(page).toHaveURL(/\/absences\//u);
  await expect(main.getByText("Student 2").first()).toBeVisible();
});

test("a principal opens the school's results, from the picture to a class's report and who needs a hand", async ({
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

  await asSchool(schoolId, async (client) => {
    const subject = foundRow(await client.query.classSubjects.findFirst({ where: { classId } }));

    const people = await client.query.enrollments.findMany({
      orderBy: { number: "asc" },
      where: { classId },
    });

    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId: subject.id,
          content: {},
          kind: "practice",
          title: "Practice",
        })
        .returning(),
    );

    const works = await client
      .insert(tables.works)
      .values(
        people.map(({ id, personId }) => ({
          assignmentId,
          classId,
          enrollmentId: id,
          finishedAt: new Date(),
          personId,
          state: "finished" as const,
        })),
      )
      .returning();

    // Two questions each, and only the first student got them wrong.
    await client
      .insert(tables.workAnswers)
      .values(
        works.flatMap(({ enrollmentId, id, personId }) =>
          ["one", "two"].map((questionKey) => ({
            answer: { durationMs: null, given: null, picked: null, score: null, usedHelp: false },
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
      );
  });

  await page.goto("/today");
  await page.getByRole("link", { name: "Results" }).click();
  await page.getByRole("link", { name: /80%/u }).click();
  await page.getByRole("link", { name: skill.name }).click();

  await expect(page.getByText("Need a hand", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Student 1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Student 2" })).toBeHidden();

  await page.goBack();
  await page.getByRole("link", { name: /^6A/u }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Class report" })).toBeVisible();
  await expect(page.getByText("5 of 5").first()).toBeVisible();

  await page.getByRole("link", { name: new RegExp(skill.name, "u") }).click();

  await expect(page.getByRole("list", { name: "Needs a hand" }).getByRole("link")).toHaveCount(1);
});
