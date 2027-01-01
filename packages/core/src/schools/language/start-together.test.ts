import { db, eq, foundRow, tables } from "@zoonk/db";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { endWriting } from "../../library/official-units/writing-rows";
import { makeOneSchool } from "../_test-utils/one-school";
import { CONTRACT } from "../_test-utils/school-contracts";
import { addSchoolSession } from "../_test-utils/school-session";
import { writeSchoolCourse } from "../_test-utils/seeded-lesson";
import { asSomeone } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { toCourseSubject } from "../classes/class-shape";
import { claimOwedContent } from "../content/claim-owed-content";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { openNextLesson, startLesson } from "../work/play-lesson";

const students = Array.from({ length: 30 }, (_, index) => ["Ari", `Student ${index}`] as const);

async function languageClass() {
  const [school, { course, first, second }, organization] = await Promise.all([
    makeOneSchool({
      classes: [{ grade: "6", name: "6A", students, subjects: ["math"] }],
      contract: CONTRACT,
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
    }),
    writeSchoolCourse(),
    aiOrganizationFixture(),
  ]);

  const courseId = course.id;
  const classSubjectId = school.subjectId("6A", "math");
  const language = { check: false, from: "en", stage: "youngTeens", to: "es" };

  await db
    .update(tables.courses)
    .set({
      format: "language",
      organizationId: organization.id,
      outlineStatus: "completed",
      targetLanguage: "es",
    })
    .where(eq(tables.courses.id, courseId));

  await db
    .update(tables.lessons)
    .set({ targetLanguage: "es" })
    .where(eq(tables.lessons.id, first.lesson.id));
  await db
    .update(tables.lessons)
    .set({ contentStatus: "running", targetLanguage: "es" })
    .where(eq(tables.lessons.id, second.lesson.id));

  await school.within((client) =>
    client
      .update(tables.classSubjects)
      .set({
        grades: [{ course: courseId, grade: "6", language }],
        subjectKey: toCourseSubject(courseId),
      })
      .where(eq(tables.classSubjects.id, classSubjectId)),
  );

  return { classSubjectId, courseId, lessonId: first.lesson.id, next: second.lesson.id, school };
}

describe("a class starting a language together", () => {
  it("opens one assignment for thirty students and claims the next lesson only once", async () => {
    const { school, next, ...place } = await languageClass();
    const { schoolId } = school;

    const identities = await Promise.all(
      students.map(async (name) => {
        const token = await addSchoolSession({ personId: school.personId(name), schoolId });
        const request = new Headers({ [SCHOOL_SESSION_HEADER]: token });
        return { account: null, request, sessionId: null };
      }),
    );

    const assignments = await Promise.all(
      identities.map((identity) =>
        asSomeone(identity, async () => {
          const { assignmentId } = await ready(changeSchool(openNextLesson, place));
          await ready(
            changeSchool(startLesson, { assignmentId, lessonId: place.lessonId, version: 1 }),
          );
          return assignmentId;
        }),
      ),
    );

    expect(new Set(assignments).size).toBe(1);

    const due = await school.within((client) =>
      client.query.schoolDues.findMany({
        columns: { rowId: true },
        where: { kind: "writeLanguageLesson" },
      }),
    );

    expect(due).toStrictEqual([{ rowId: next }]);

    const work = {
      kind: "writeLanguageLesson" as const,
      rowId: foundRow(due).rowId,
      schoolId,
      tries: 1,
    };
    const claim = () => claimOwedContent({ now: new Date(), owed: [work] });
    const runs = (await Promise.all([claim(), claim()])).flatMap((result) => result.runs);
    const rows = await db.query.contentWritings.findMany({ where: { itemId: next } });

    await endWriting({ ids: rows.map((row) => row.id), state: "written" });
    expect(runs.map((run) => run.itemId)).toStrictEqual([next]);
    expect(rows).toHaveLength(1);
  });
});
