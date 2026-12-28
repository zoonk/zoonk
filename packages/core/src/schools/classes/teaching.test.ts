import { tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeGrades } from "../marks/see-grades";
import { seePerson } from "../people/see-person";
import { giveRole, leaveStaff } from "../roles/staff-roles";
import { listClasses } from "./list-classes";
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

/** What a teacher's page says they teach, such as "6A math". */
async function readTaught(school: School, name: readonly [string, string]) {
  const seen = await askSchool(seePerson, { personId: school.personId(name) });
  const jobs = seen.status === "ready" ? seen.data.jobs : [];

  return jobs
    .map(({ class: ofClass, subject }) => `${ofClass?.name} ${subject?.name.en ?? "whole"}`)
    .toSorted();
}

describe("what one of the staff teaches", () => {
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

    // With nobody named for it, it comes with the class again.
    await school.signIn();

    await changeSchool(setSubjectTeacher, {
      classSubjectId: school.subjectId("6A", "math"),
      personId: null,
    });

    await expect(openGrades()).resolves.toStrictEqual(["ready", "ready"]);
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
