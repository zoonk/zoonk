import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { getMyAccess } from "../access/my-access";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { giveCourseToClass, giveCourseToGrade, takeCourseFromGrade } from "../courses/give-course";
import { switchSchoolTool } from "../settings/change-tools";
import { changeClass, removeClassSubject } from "./change-class";
import { listClasses } from "./list-classes";
import { makeClass } from "./make-class";
import { seeClassSetup } from "./see-class-setup";
import { setSubjectTeacher } from "./teachers";

const GRACE = ["Grace", "Lin"] as const;
const THEO = ["Theo", "Park"] as const;
const AVA = ["Ava", "Moss"] as const;

const CLASSES = [
  { grade: "6", name: "6A", students: [AVA], subjects: ["math", "art"] },
  { grade: "7", name: "7B", students: [], subjects: ["math"] },
] as const;

describe("classes", () => {
  it("hands a subject over in October, and keeps what was the old teacher's in the record", async () => {
    const [grace, theo] = await Promise.all([userFixture(), userFixture()]);

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        {
          email: grace.email,
          name: GRACE,
          place: { inClass: "6A", subject: "math" },
          role: "teacher",
        },
        {
          email: theo.email,
          name: THEO,
          place: { inClass: "7B", subject: "math" },
          role: "teacher",
        },
      ],
    });

    const { schoolId } = school;
    const classSubjectId = school.subjectId("6A", "math");

    await changeSchool(setSubjectTeacher, { classSubjectId, personId: school.personId(THEO) });

    const roles = await school.within((db) =>
      db.schoolRole.findMany({
        orderBy: { startsAt: "asc" },
        select: { endsAt: true, personId: true },
        where: { classSubjectId },
      }),
    );

    expect(roles).toStrictEqual([
      { endsAt: expect.any(Date) as Date, personId: school.personId(GRACE) },
      { endsAt: null, personId: school.personId(THEO) },
    ]);

    await signInToSchool(theo);

    await expect(askSchool(listClasses, { schoolId })).resolves.toMatchObject({
      data: { classes: [{ name: "6A" }, { name: "7B" }] },
    });

    // Her access ends with the class: she has nothing here anymore.
    await signInToSchool(grace);

    await expect(askSchool(listClasses, { schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("holds two grades, and a grade someone is in can't leave", async () => {
    const school = await makeOneSchool({ classes: CLASSES });
    const { schoolId } = school;
    const classId = school.classId("6A");

    await changeSchool(changeClass, { classId, gradeKeys: ["6", "7"], room: { has: ["phone"] } });

    await expect(changeSchool(changeClass, { classId, gradeKeys: ["7"] })).resolves.toStrictEqual({
      reason: "gradeInUse",
      status: "refused",
    });

    await expect(askSchool(seeClassSetup, { classId })).resolves.toMatchObject({
      data: {
        gradeKeys: ["6", "7"],
        room: { has: ["phone"] },
        subjects: [
          { grades: [{ grade: "6" }, { grade: "7" }], key: "math" },
          {
            grades: [
              { curriculum: null, grade: "6" },
              { curriculum: null, grade: "7" },
            ],
            key: "art",
          },
        ],
      },
    });

    await expect(
      changeSchool(makeClass, { gradeKeys: ["6"], name: "6A", schoolId }),
    ).resolves.toStrictEqual({ reason: "nameTaken", status: "refused" });

    // A confirmed school's students come from its list, with its checks.

    await expect(
      changeSchool(makeClass, { gradeKeys: ["6"], name: "6C", schoolId, students: "Ada" }),
    ).resolves.toStrictEqual({ reason: "bringPeople", status: "refused" });
  });

  it("gives a grade a course nobody wrote yet, owes it once, and takes it back", async () => {
    const school = await makeOneSchool({ classes: CLASSES });
    const { schoolId } = school;
    const course = { courseId: null, grade: "6", subject: "science" };

    await changeSchool(giveCourseToGrade, { ...course, schoolId });
    await changeSchool(giveCourseToGrade, { ...course, schoolId });

    const read = () =>
      school.within(async (db) => ({
        dues: await db.schoolDue.count({ where: { kind: "writeCourse" } }),
        subjects: await db.classSubject.findMany({
          select: { classId: true, grades: true },
          where: { subjectKey: "science" },
        }),
      }));

    await expect(read()).resolves.toStrictEqual({
      dues: 1,
      subjects: [{ classId: school.classId("6A"), grades: [{ grade: "6", wantsCourse: true }] }],
    });

    await changeSchool(takeCourseFromGrade, { ...course, schoolId });

    await expect(read()).resolves.toMatchObject({
      dues: 0,
      subjects: [{ grades: [{ grade: "6" }] }],
    });

    // A course written for grown readers isn't for a class of eleven-year-olds, whoever asks.

    await expect(
      changeSchool(giveCourseToClass, {
        classId: school.classId("6A"),
        courseId: null,
        grade: "6",
        subject: null,
      }),
    ).resolves.toStrictEqual({ reason: "notFound", status: "refused" });
  });

  it("lets a subject's teacher change that subject's course and no other's", async () => {
    const theo = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        {
          email: theo.email,
          name: THEO,
          place: { inClass: "6A", subject: "math" },
          role: "teacher",
        },
      ],
    });

    await signInToSchool(theo);

    const give = (subject: string) =>
      changeSchool(giveCourseToClass, {
        classId: school.classId("6A"),
        courseId: null,
        grade: "6",
        subject,
      });

    await expect(give("math")).resolves.toMatchObject({ status: "ready" });
    await expect(give("art")).resolves.toStrictEqual({ reason: "notFound", status: "refused" });
  });

  it("doesn't let the office give itself a class to mark", async () => {
    const olga = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { email: olga.email, name: ["Olga", "Rossi"], role: "office" },
        { name: GRACE, place: { inClass: "7B" }, role: "teacher" },
      ],
    });

    await signInToSchool(olga);
    const classSubjectId = school.subjectId("6A", "math");

    const assign = (name: readonly [string, string]) =>
      changeSchool(setSubjectTeacher, { classSubjectId, personId: school.personId(name) });

    await expect(assign(["Olga", "Rossi"])).resolves.toStrictEqual({
      reason: "notYourself",
      status: "refused",
    });

    await expect(assign(GRACE)).resolves.toMatchObject({ status: "ready" });
  });

  it("takes a tool out of everyone's pages and leaves its records", async () => {
    const school = await makeOneSchool({ classes: CLASSES });
    const { schoolId } = school;

    await expect(getMyAccess({ schoolId })).resolves.toMatchObject({
      attendance: { can: "change", everywhere: true },
    });

    await changeSchool(switchSchoolTool, { on: false, schoolId, tool: "attendance" });
    const access = await getMyAccess({ schoolId });

    expect(access.attendance).toBeUndefined();
    expect(access.marks).toStrictEqual({ can: "change", everywhere: true });

    await changeSchool(switchSchoolTool, { on: true, schoolId, tool: "attendance" });

    await expect(getMyAccess({ schoolId })).resolves.toHaveProperty("attendance");
  });

  it("takes out a subject nobody teaches, and never one with a teacher", async () => {
    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [{ name: GRACE, place: { inClass: "6A", subject: "math" }, role: "teacher" }],
    });

    const remove = (subject: string) =>
      changeSchool(removeClassSubject, { classSubjectId: school.subjectId("6A", subject) });

    await expect(remove("math")).resolves.toStrictEqual({
      reason: "hasTeacher",
      status: "refused",
    });

    await expect(remove("art")).resolves.toMatchObject({ status: "ready" });
  });
});
