import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, tables } from "@zoonk/db";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { getPublicCertificate } from "../../certificates/get-public-certificate";
import { ANA, BO, makeTestSchool } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { deleteAboutChild } from "../data/forget-child";
import { changePerson } from "../people/change-person";
import { moveStudent } from "../people/enrollments";
import { seeNextLesson } from "../work/see-lesson";
import { listMyWork } from "./list-my-work";
import { seeCertificates, takeCertificate } from "./own-certificates";

/** A class in the middle of a course of two lessons, each written. */
async function makeClassWithCourse() {
  const [school, { course, lessons }] = await Promise.all([
    makeTestSchool(),
    catalogCourseFixture({ lessonCounts: [1, 1], title: `Python ${randomUUID()}` }),
  ]);

  const lessonIds = lessons.flat().map(({ id }) => id);
  const classId = school.classId("6A");
  const classSubjectId = school.subjectId("6A", "math");

  await db
    .insert(tables.steps)
    .values(
      lessonIds.map((lessonId) => ({
        content: playableStepContent.explanation,
        generatedAt: new Date(0),
        kind: "explanation" as const,
        lessonId,
        model: "test",
        position: 0,
        promptVersion: "1",
        runId: "test",
      })),
    );

  await school.within((client) =>
    client
      .update(tables.classSubjects)
      .set({ grades: [{ course: course.id, grade: "6" }] })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  const finish = (lessonId = "", name: typeof ANA = ANA, again: string | null = null) =>
    school.within(async (client) => {
      const given = {
        classId,
        classSubjectId,
        kind: "lesson",
        lessonId,
      } satisfies Filter<"assignments">;

      const { id: assignmentId } =
        (await client.query.assignments.findFirst({ where: given })) ??
        foundRow(
          await client
            .insert(tables.assignments)
            .values({ ...given, lessonVersion: 1 })
            .returning(),
        );

      await client
        .insert(tables.works)
        .values({
          assignmentId,
          classId,
          enrollmentId: school.enrollmentId(name),
          finishedAt: new Date(`${again ?? "2026-09-15"}T15:00:00Z`),
          personId: school.personId(name),
          state: "finished",
          try: again ? 2 : 1,
        });
    });

  const take = () =>
    school.asStudent(ANA, () =>
      changeSchool(takeCertificate, { classSubjectId, courseId: course.id }),
    );

  return { course, finish, lessonIds, school, take };
}

describe("a student's certificate", () => {
  it("comes with the last lesson, once, with initials for the world and the whole name on paper", async () => {
    const { course, finish, lessonIds, school, take } = await makeClassWithCourse();
    const personId = school.personId(ANA);

    await finish(lessonIds[0], ANA);
    // What a classmate did is no help.
    await finish(lessonIds[1], BO);

    await expect(take()).resolves.toMatchObject({ reason: "notFinished", status: "refused" });

    await finish(lessonIds[1], ANA);
    const taken = await take();

    expect(taken).toMatchObject({ data: { personId }, status: "ready" });

    const code = taken.status === "ready" ? taken.data.code : "";

    await expect(take()).resolves.toMatchObject({ data: { code } });

    await expect(
      school.asStudent(ANA, () => askSchool(seeCertificates, { personId })),
    ).resolves.toMatchObject({
      data: {
        certificates: [{ code, completedOn: "2026-09-15", title: course.title }],
        name: "Ana Sol",
      },
    });

    const shown = await getPublicCertificate(code);

    expect(shown).toMatchObject({
      completedOn: "2026-09-15",
      minutes: null,
      recipientName: "A. S.",
      school: { isStudents: true, name: "Riverside School" },
      title: course.title,
    });

    expect(JSON.stringify(shown)).not.toMatch(/Ana|Sol/u);
  });

  it("counts the lessons done in the class they left that year, and goes on from there", async () => {
    const { course, finish, lessonIds, school, take } = await makeClassWithCourse();
    const personId = school.personId(ANA);
    const [firstId, secondId] = lessonIds;
    await finish(firstId);

    await school.within((client) =>
      client
        .update(tables.classSubjects)
        .set({ grades: [{ course: course.id, grade: "6" }] })
        .where(eq(tables.classSubjects.id, school.subjectId("6B", "math"))),
    );

    const from = toIsoDay(new Date());

    await changeSchool(moveStudent, { classId: school.classId("6B"), from, personId });

    const next = { classSubjectId: school.subjectId("6B", "math"), courseId: course.id };

    await expect(
      school.asStudent(ANA, () => askSchool(seeNextLesson, next)),
    ).resolves.toMatchObject({ data: { lesson: { id: secondId } } });

    await expect(school.asStudent(ANA, () => askSchool(listMyWork, {}))).resolves.toMatchObject({
      data: { doneBefore: [firstId] },
    });

    await finish(secondId);

    await expect(take()).resolves.toMatchObject({ status: "notFound" });

    await expect(
      school.asStudent(ANA, () => changeSchool(takeCertificate, next)),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("is of the day the course was first finished, whatever was done again since", async () => {
    const { finish, lessonIds, take } = await makeClassWithCourse();

    await finish(lessonIds[0], ANA);
    await finish(lessonIds[1], ANA);
    await finish(lessonIds[0], ANA, "2026-09-22");

    await expect(take()).resolves.toMatchObject({ data: { completedOn: "2026-09-15" } });
  });

  it("follows a corrected name by its initials, and names nobody once the school forgot them", async () => {
    const { finish, lessonIds, school, take } = await makeClassWithCourse();
    const personId = school.personId(ANA);

    await finish(lessonIds[0], ANA);
    await finish(lessonIds[1], ANA);
    const taken = await take();
    const code = taken.status === "ready" ? taken.data.code : "";

    await changeSchool(changePerson, {
      facts: { familyName: "Moreira", givenName: "Ana" },
      personId,
    });

    await expect(getPublicCertificate(code)).resolves.toMatchObject({ recipientName: "A. M." });

    await deleteAboutChild({ personId, schoolId: school.schoolId });

    await expect(getPublicCertificate(code)).resolves.toMatchObject({
      recipientName: null,
      school: { name: "Riverside School" },
    });
  });
});
