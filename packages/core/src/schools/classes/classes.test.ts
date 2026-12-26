import { setTimeout as delay } from "node:timers/promises";
import { db as database, eq, foundRow, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { readSchoolReader } from "../access/reader";
import { runChange } from "../access/run-change";
import { askSchool, changeSchool } from "../access/run-school-capability";
import {
  giveCourseToClass,
  giveCourseToGrade,
  takeCourseFromClass,
  takeCourseFromGrade,
} from "../courses/give-course";
import { getMyAreas } from "../schools/my-schools";
import { switchSchoolTool } from "../settings/change-tools";
import { changeClass, removeClassSubject, setSubjectHours } from "./change-class";
import { listClasses } from "./list-classes";
import { makeClass } from "./make-class";
import { seeClassSetup } from "./see-class-setup";
import { setClassTeacher, setSubjectTeacher } from "./teachers";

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
      db.query.schoolRoles.findMany({
        columns: { endsAt: true, personId: true },
        orderBy: { startsAt: "asc" },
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

  it("hands a subject two people teach over from the one its page changes, and leaves the other", async () => {
    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { name: GRACE, place: { inClass: "6A", subject: "math" }, role: "teacher" },
        { name: THEO, place: { inClass: "6A", subject: "math" }, role: "teacher" },
        { name: ["Rita", "Mar"], place: { inClass: "7B" }, role: "teacher" },
      ],
    });

    const readMath = async () => {
      const seen = await askSchool(seeClassSetup, { classId: school.classId("6A") });
      const math = seen.status === "ready" ? seen.data.subjects[0] : undefined;
      return [math?.teacher, ...(math?.others ?? [])].map((person) => person?.id);
    };

    const [first, second] = await readMath();
    const personId = school.personId(["Rita", "Mar"]);

    expect(new Set([first, second])).toStrictEqual(
      new Set([school.personId(GRACE), school.personId(THEO)]),
    );

    await changeSchool(setSubjectTeacher, {
      classSubjectId: school.subjectId("6A", "math"),
      personId,
    });

    await expect(readMath()).resolves.toStrictEqual([personId, second]);
  });

  it("has one teacher after two people pick at once, the one its page shows", async () => {
    const office = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { email: office.email, name: ["Olga", "Rossi"], role: "office" },
        { name: GRACE, place: { inClass: "6A", subject: "math" }, role: "teacher" },
        { name: THEO, place: { inClass: "7B", subject: "math" }, role: "teacher" },
        { name: ["Rita", "Mar"], place: { inClass: "7B" }, role: "teacher" },
      ],
    });

    const classSubjectId = school.subjectId("6A", "math");
    const principal = await readSchoolReader();
    await signInToSchool(office);
    const second = await readSchoolReader();

    const pick = (reader: typeof principal, name: readonly [string, string]) => {
      if (!reader) {
        throw new Error("Nobody is signed in");
      }

      return runChange({
        capability: setSubjectTeacher,
        reader,
        sent: { classSubjectId, personId: school.personId(name) },
      });
    };

    // Neither can end Grace's role until both have looked at it.
    const locked = Promise.withResolvers<null>();

    const holding = school.within(async (db) => {
      await db.execute(sql`
        SELECT id FROM school_roles WHERE class_subject_id = ${classSubjectId}::uuid FOR UPDATE`);

      locked.resolve(null);
      await delay(300);
    });

    await locked.promise;
    const picks = await Promise.all([pick(principal, THEO), pick(second, ["Rita", "Mar"])]);
    await holding;

    expect(picks.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);

    const open = await school.within((db) =>
      db.query.schoolRoles.findMany({
        columns: { personId: true },
        where: { classSubjectId, endsAt: { isNull: true } },
      }),
    );

    expect(open).toHaveLength(1);

    await school.signIn();

    await expect(
      askSchool(seeClassSetup, { classId: school.classId("6A") }),
    ).resolves.toMatchObject({
      data: { subjects: [{ key: "math", teacher: { id: open[0]?.personId } }, {}] },
    });
  });

  it("tells a school when its teacher has two classes at once, and never what they do in another", async () => {
    const theo = await userFixture();
    const nine = [{ day: 1, ends: "09:50", starts: "09:00" }];

    const staff = [
      { email: theo.email, name: THEO, place: { inClass: "6A", subject: "math" }, role: "teacher" },
    ] as const;

    const first = await makeOneSchool({ classes: CLASSES, staff });

    await changeSchool(setSubjectHours, {
      classSubjectId: first.subjectId("6A", "math"),
      meets: nine,
    });

    const second = await makeOneSchool({ classes: CLASSES, staff });

    await changeSchool(setSubjectHours, {
      classSubjectId: second.subjectId("6A", "math"),
      meets: nine,
    });

    const setup = await askSchool(seeClassSetup, { classId: second.classId("6A") });

    expect(setup).toMatchObject({ data: { subjects: [{ clash: null, key: "math" }, {}] } });

    await second.within((db) =>
      db
        .update(tables.classSubjects)
        .set({ meets: nine })
        .where(eq(tables.classSubjects.id, second.subjectId("7B", "math")))
        .returning()
        .then(foundRow),
    );

    await changeSchool(setSubjectTeacher, {
      classSubjectId: second.subjectId("7B", "math"),
      personId: second.personId(THEO),
    });

    const both = await askSchool(seeClassSetup, { classId: second.classId("6A") });

    expect(both).toMatchObject({
      data: { subjects: [{ clash: { className: "7B" }, key: "math" }, {}] },
    });

    await signInToSchool(theo);

    await expect(askSchool(listClasses, { schoolId: first.schoolId })).resolves.toMatchObject({
      data: { classes: [{ id: first.classId("6A") }] },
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

  it("gives a course to the classes without it, and takes back that press alone", async () => {
    const [first, second, third] = ["6A", "6C", "6D"];

    const school = await makeOneSchool({
      classes: [first, second, third].map((name) => ({
        grade: "6",
        name,
        students: [],
        subjects: ["math"],
      })),
    });

    const { schoolId } = school;
    const course = { courseId: null, grade: "6", subject: "science" };

    /** Which classes wait for the course, and what's owed for them. */
    const read = () =>
      school.within(async (db) => {
        const subjects = await db.query.classSubjects.findMany({
          columns: { classId: true, grades: true },
          where: { subjectKey: "science" },
        });

        return {
          dues: await db.$count(tables.schoolDues, eq(tables.schoolDues.kind, "writeCourse")),
          waiting: subjects
            .filter(({ grades }) => JSON.stringify(grades).includes("wantsCourse"))
            .map(({ classId }) => classId)
            .toSorted(),
        };
      });

    // One already has it, which the grade's press leaves as it is.
    await ready(changeSchool(giveCourseToClass, { ...course, classId: school.classId(first) }));
    const given = await ready(changeSchool(giveCourseToGrade, { ...course, schoolId }));

    expect(given.classes).toBe(2);
    await expect(read()).resolves.toMatchObject({ dues: 3 });

    const { giftId } = given;
    await changeSchool(takeCourseFromGrade, { giftId, schoolId });

    await expect(read()).resolves.toStrictEqual({ dues: 1, waiting: [school.classId(first)] });

    // Pressed again, it has nothing left to take.
    await expect(changeSchool(takeCourseFromGrade, { giftId, schoolId })).resolves.toMatchObject({
      data: { classes: 0 },
    });

    // A course written for grown readers isn't for a class of eleven-year-olds, whoever asks.
    await expect(
      changeSchool(giveCourseToClass, {
        classId: school.classId(first),
        courseId: null,
        grade: "6",
        subject: null,
      }),
    ).resolves.toStrictEqual({ reason: "notFound", status: "refused" });
  });

  it("still owes a mixed class the course its other grade waits for", async () => {
    const school = await makeOneSchool({ classes: CLASSES });
    const classId = school.classId("6A");
    await changeSchool(changeClass, { classId, gradeKeys: ["6", "7"] });

    const give = (grade: string) =>
      ready(changeSchool(giveCourseToClass, { classId, courseId: null, grade, subject: "math" }));

    const sixth = await give("6");
    const seventh = await give("7");

    const owed = () =>
      school.within((db) =>
        db.$count(tables.schoolDues, eq(tables.schoolDues.kind, "writeCourse")),
      );

    await changeSchool(takeCourseFromClass, { classId, giftId: sixth.giftId });

    await expect(owed()).resolves.toBe(1);

    await changeSchool(takeCourseFromClass, { classId, giftId: seventh.giftId });

    await expect(owed()).resolves.toBe(0);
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

  it("doesn't let the office take a whole class with one subject of it, nor a stand-in take one for good", async () => {
    const [olga, theo] = [await userFixture(), await userFixture()];

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { email: olga.email, name: ["Olga", "Rossi"], role: "office" },
        { email: theo.email, name: ["Theo", "Park"], role: "coordinator" },
        { name: GRACE, place: { inClass: "7B" }, role: "teacher" },
      ],
    });

    await school.within(async (db) => {
      await db
        .insert(tables.schoolRoles)
        .values({
          classSubjectId: school.subjectId("6A", "math"),
          personId: school.personId(["Olga", "Rossi"]),
          reach: "classSubject",
          role: "teacher",
        });

      await db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date("2099-01-01") })
        .where(eq(tables.schoolRoles.personId, school.personId(["Theo", "Park"])));
    });

    const take = (name: readonly [string, string]) =>
      changeSchool(setClassTeacher, {
        classId: school.classId("6A"),
        personId: school.personId(name),
      });

    const refused = { reason: "notYourself", status: "refused" };

    await signInToSchool(olga);

    await expect(take(["Olga", "Rossi"])).resolves.toStrictEqual(refused);

    await signInToSchool(theo);

    await expect(take(["Theo", "Park"])).resolves.toStrictEqual(refused);
    await expect(take(GRACE)).resolves.toMatchObject({ status: "ready" });
  });

  it("keeps a class's teacher out of reach of who has one subject of it, where teachers change classes", async () => {
    const theo = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        {
          email: theo.email,
          name: ["Theo", "Park"],
          place: { inClass: "6A", subject: "math" },
          role: "teacher",
        },
      ],
    });

    await database
      .update(tables.schools)
      .set({
        settings: {
          roles: { teacher: { access: { classes: "change", marks: "change", people: "see" } } },
        },
      })
      .where(eq(tables.schools.id, school.schoolId));

    await signInToSchool(theo);
    const theirs = { classSubjectId: school.subjectId("6A", "math"), personId: null };

    await expect(
      changeSchool(setClassTeacher, {
        classId: school.classId("6A"),
        personId: school.personId(["Theo", "Park"]),
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    // The right itself is there, for the subject that's theirs.
    await expect(changeSchool(setSubjectTeacher, theirs)).resolves.toMatchObject({
      status: "ready",
    });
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

    await expect(getMyAreas({ schoolId })).resolves.toMatchObject({ attendance: "change" });

    await changeSchool(switchSchoolTool, { on: false, schoolId, tool: "attendance" });
    const areas = await getMyAreas({ schoolId });

    expect(areas.attendance).toBeUndefined();
    expect(areas.marks).toBe("change");

    await changeSchool(switchSchoolTool, { on: true, schoolId, tool: "attendance" });

    await expect(getMyAreas({ schoolId })).resolves.toHaveProperty("attendance");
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
