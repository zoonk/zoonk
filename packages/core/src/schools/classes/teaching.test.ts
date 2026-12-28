import { foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeClass } from "../day/see-class";
import { seeGrades } from "../marks/see-grades";
import { seePerson } from "../people/see-person";
import { giveRole, leaveStaff } from "../roles/staff-roles";
import { listTeaching } from "../teaching/list-teaching";
import { listClasses } from "./list-classes";
import { setClassHours } from "./set-class-hours";
import { setSubjectTeacher, setTeaching } from "./teachers";

const GRACE = ["Grace", "Lin"] as const;
const THEO = ["Theo", "Park"] as const;

const CLASSES = [
  { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math", "art"] },
  { grade: "7", name: "7B", students: [], subjects: ["math"] },
] as const;

type School = Awaited<ReturnType<typeof makeOneSchool>>;

function teachesMath(name: readonly [string, string]) {
  return { name, place: { inClass: "6A", subject: "math" }, role: "teacher" as const };
}

/** A 6A whose math is Grace's, and the rest Theo's. */
async function makeTwoTeachers() {
  const [grace, theo] = await Promise.all([userFixture(), userFixture()]);

  const school = await makeOneSchool({
    classes: CLASSES,
    staff: [
      { ...teachesMath(GRACE), email: grace.email },
      { email: theo.email, name: THEO, place: { inClass: "6A" }, role: "teacher" },
    ],
  });

  return { grace, school, theo };
}

/** What a teacher's page says they teach, such as "6A math". */
async function readTaught(school: School, name: readonly [string, string]) {
  const seen = await askSchool(seePerson, { personId: school.personId(name) });
  const jobs = seen.status === "ready" ? seen.data.jobs : [];

  return jobs
    .map(({ class: ofClass, subject }) => `${ofClass?.name} ${subject?.name.en ?? "whole"}`)
    .toSorted();
}

describe("what one of the staff teaches", () => {
  it("says which subjects are theirs to teach, for whoever only looks at the rest", async () => {
    const nadia = await userFixture();
    const name = ["Nadia", "Yoon"] as const;

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { email: nadia.email, name, place: { inClass: "6A", subject: "art" }, role: "teacher" },
      ],
    });

    // The whole school is hers as its counselor, whose job sees every class and grades none.
    await school.within((db) =>
      db
        .insert(tables.schoolRoles)
        .values({ personId: school.personId(name), reach: "school", role: "counselor" })
        .returning()
        .then(foundRow),
    );

    await signInToSchool(nadia, new Date());

    await expect(askSchool(seeClass, { classId: school.classId("6A") })).resolves.toMatchObject({
      data: {
        may: { giveWork: true, seeMarks: true },
        subjects: [
          { key: "math", mayGiveWork: false, maySeeMarks: false },
          { key: "art", mayGiveWork: true, maySeeMarks: true },
        ],
      },
      status: "ready",
    });
  });

  it("leaves a subject to the teacher named for it, for whoever has the rest of the class", async () => {
    const theo = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        teachesMath(GRACE),
        { email: theo.email, name: THEO, place: { inClass: "6A" }, role: "teacher" },
      ],
    });

    const openGrades = async () => {
      await signInToSchool(theo, new Date());

      const [math, art] = await Promise.all(
        ["math", "art"].map((subject) =>
          askSchool(seeGrades, { classSubjectId: school.subjectId("6A", subject) }),
        ),
      );

      return [math?.status, art?.status];
    };

    await expect(openGrades()).resolves.toStrictEqual(["notFound", "ready"]);

    // Standing in for its teacher gives what that job does, which is no grades.
    await school.signInAgain();

    await expect(
      changeSchool(giveRole, {
        places: [{ classId: school.classId("6A"), classSubjectId: school.subjectId("6A", "math") }],
        role: "substitute",
        schoolId: school.schoolId,
        who: { personId: school.personId(THEO) },
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(openGrades()).resolves.toStrictEqual(["notFound", "ready"]);

    // With nobody named for it, it comes with the class again.
    await school.signIn();

    await changeSchool(setSubjectTeacher, {
      classSubjectId: school.subjectId("6A", "math"),
      personId: null,
    });

    await expect(openGrades()).resolves.toStrictEqual(["ready", "ready"]);
  });

  it("opens a class's plans on the subjects they teach there, and on all of them for whoever leads the school", async () => {
    const { grace, school, theo } = await makeTwoTeachers();

    const listPlanned = async () => {
      const seen = await askSchool(listTeaching, {
        classId: school.classId("6A"),
        range: { days: 0, kind: "ahead" },
      });

      return seen.status === "ready" ? seen.data.tracks.map(({ subjectKey }) => subjectKey) : null;
    };

    await signInToSchool(grace, new Date());

    await expect(listPlanned()).resolves.toStrictEqual(["math"]);

    await signInToSchool(theo, new Date());

    await expect(listPlanned()).resolves.toStrictEqual(["art"]);

    await school.signIn();

    await expect(listPlanned()).resolves.toStrictEqual(["math", "art"]);
  });

  it("changes the hours of their own subjects alone, where a school lets its teachers change classes", async () => {
    const { grace, school, theo } = await makeTwoTeachers();

    await setSettings(school.schoolId, { roles: { teacher: { access: { classes: "change" } } } });

    const tryBoth = () =>
      Promise.all(
        ["math", "art"].map(async (subject) => {
          const { status } = await changeSchool(setClassHours, {
            classId: school.classId("6A"),
            hours: [
              {
                classSubjectId: school.subjectId("6A", subject),
                meets: [{ day: 1, ends: "09:50", starts: "09:00" }],
                was: [],
              },
            ],
          });

          return status;
        }),
      );

    await signInToSchool(grace, new Date());

    await expect(tryBoth()).resolves.toStrictEqual(["ready", "refused"]);

    await signInToSchool(theo, new Date());

    await expect(tryBoth()).resolves.toStrictEqual(["refused", "ready"]);
  });

  it("lets nobody change by one job what another only shows them", async () => {
    const grace = await userFixture();

    const school = await makeOneSchool({
      classes: CLASSES,
      staff: [
        { ...teachesMath(GRACE), email: grace.email },
        { name: GRACE, place: { inClass: "6A" }, role: "substitute" },
      ],
    });

    await setSettings(school.schoolId, { roles: { teacher: { access: { classes: "change" } } } });
    await signInToSchool(grace, new Date());

    const setArt = await changeSchool(setClassHours, {
      classId: school.classId("6A"),
      hours: [{ classSubjectId: school.subjectId("6A", "art"), meets: [], was: [] }],
    });

    expect(setArt.status).toBe("refused");
  });

  it("changes in one go, and takes nothing from whoever teaches it with them", async () => {
    const staff = [GRACE, THEO].map((name) => teachesMath(name));
    const school = await makeOneSchool({ classes: CLASSES, staff });

    const art = { classId: school.classId("6A"), classSubjectId: school.subjectId("6A", "art") };

    await expect(
      changeSchool(setTeaching, {
        personId: school.personId(GRACE),
        places: [art, { classId: school.classId("7B"), classSubjectId: null }],
        schoolId: school.schoolId,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(readTaught(school, GRACE)).resolves.toStrictEqual(["6A Art", "7B whole"]);
    await expect(readTaught(school, THEO)).resolves.toStrictEqual(["6A Mathematics"]);
  });

  it("leaves a closed year's classes as they were", async () => {
    const school = await makeOneSchool({ classes: CLASSES, staff: [teachesMath(GRACE)] });
    const { schoolId } = school;
    const personId = school.personId(GRACE);
    await school.signInAgain();

    // 2026 closes, and a new 6A opens with math in it.
    const next = await school.within(async (db) => {
      const { endsOn, rules, startsOn } = foundRow(await db.query.schoolYears.findFirst());
      await db.update(tables.schoolYears).set({ state: "closed" });

      const year = await db
        .insert(tables.schoolYears)
        .values({ endsOn, name: "Next", rules, startsOn, state: "open" })
        .returning()
        .then(foundRow);

      const { id: classId } = await db
        .insert(tables.schoolClasses)
        .values({ gradeKeys: ["6"], name: "6A", yearId: year.id })
        .returning()
        .then(foundRow);

      const { id: classSubjectId } = await db
        .insert(tables.classSubjects)
        .values({ classId, subjectKey: "math" })
        .returning()
        .then(foundRow);

      return { classId, classSubjectId };
    });

    const old = { classId: school.classId("6A"), classSubjectId: null };
    const refused = { reason: "yearClosed", status: "refused" };

    await expect(
      Promise.all([
        changeSchool(setTeaching, { personId, places: [next, old], schoolId }),
        changeSchool(giveRole, { places: [old], role: "teacher", schoolId, who: { personId } }),
      ]),
    ).resolves.toStrictEqual([refused, refused]);

    await expect(
      changeSchool(setTeaching, { personId, places: [next], schoolId }),
    ).resolves.toMatchObject({ status: "ready" });

    const roles = await school.within((db) =>
      db.query.schoolRoles.findMany({ columns: { endsAt: true }, where: { personId } }),
    );

    expect(roles).toStrictEqual([{ endsAt: null }, { endsAt: null }]);

    // Two classes with one name, and their page says this year's.
    await expect(readTaught(school, GRACE)).resolves.toStrictEqual(["6A Mathematics"]);
  });

  it("is given for several classes at once, and all of it ends with the day they leave", async () => {
    const grace = await userFixture();
    const school = await makeOneSchool({ classes: CLASSES });
    const { schoolId } = school;
    await school.signInAgain();

    const given = await changeSchool(giveRole, {
      places: ["6A", "7B"].map((name) => ({
        classId: school.classId(name),
        classSubjectId: school.subjectId(name, "math"),
      })),
      role: "teacher",
      schoolId,
      who: { familyName: "Lin", givenName: "Grace" },
    });

    const personId = given.status === "ready" ? given.data.personId : "";

    await school.within((db) =>
      db.insert(tables.schoolLogins).values({ personId, userId: grace.id }),
    );

    await signInToSchool(grace, new Date());

    await expect(askSchool(listClasses, { schoolId })).resolves.toMatchObject({
      data: { classes: [{ name: "6A" }, { name: "7B" }] },
    });

    await school.signInAgain();

    await expect(changeSchool(leaveStaff, { personId, schoolId })).resolves.toMatchObject({
      status: "ready",
    });

    await signInToSchool(grace, new Date());

    await expect(askSchool(listClasses, { schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
