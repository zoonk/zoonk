import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool, signInWithSchoolSession } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { announceAbsence } from "../absences/announce-absence";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { seeStudentDays } from "../attendance/see-student-days";
import { addToTalk } from "../attention/change-talks";
import { countToTalk, seeToTalk } from "../attention/see-to-talk";
import { shareTerm } from "../marks/close-term";
import { seeSharedMarks } from "../marks/shared-marks";
import { seeTeachers } from "../messages/write-to-teacher";
import { listMyWork } from "../student/list-my-work";
import { makeNextYear } from "./next-year";
import { openSchoolYear } from "./open-and-close";

const ANA = ["Ana", "Reis"] as const;
const ROSA = ["Rosa", "Reis"] as const;
const GRACE = ["Grace", "Lin"] as const;
const THEO = ["Theo", "Park"] as const;

/** A school opens next year while this one still has weeks to go, and its last marks to share. */
describe("a child with a class in this year and one in the next", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let mother: Account;
  let grace: Account;

  const ana = () => ({ personId: school.personId(ANA) });

  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date("2026-11-30T15:00:00Z"), toFake: ["Date"] });
    mother = await userFixture({ name: "Rosa Reis" });
    grace = await userFixture({ name: "Grace Lin" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [ANA], subjects: ["math"] },
        { grade: "7", name: "7A", students: [], subjects: ["math"] },
      ],
      families: [
        {
          children: [{ maySee: true, name: ANA }],
          email: mother.email,
          name: ROSA,
          relation: "mother",
        },
      ],
      place: "BR",
      staff: [
        { name: ["Carl", "Yoon"], role: "counselor" },
        { email: grace.email, name: GRACE, place: { inClass: "6A" }, role: "teacher" },
        { name: THEO, place: { inClass: "7A" }, role: "teacher" },
      ],
      timeZone: "America/Sao_Paulo",
    });

    await writeColumns(school, [
      { className: "6A", marks: [[ANA, 8]], subject: "math", termKey: "1" },
    ]);

    await closeTerms({ className: "6A", school, subject: "math", termKeys: ["1"] });
    const classSubjectId = school.subjectId("6A", "math");
    await ready(changeSchool(shareTerm, { classSubjectId, termKey: "1" }));

    const made = await ready(
      changeSchool(makeNextYear, {
        groups: [
          { classId: school.classId("6A"), gradeKey: "6", to: { classId: school.classId("7A") } },
        ],
        yearId: school.yearId,
      }),
    );

    await ready(changeSchool(openSchoolYear, { yearId: made.yearId }));
  }, 60_000);

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-12-02T15:00:00Z"), toFake: ["Date"] });
    await school.signIn();
  });

  it("shows her family this year's marks and days, and her teachers of today", async () => {
    await signInToSchool(mother);
    const marks = await askSchool(seeSharedMarks, ana());

    expect.soft(marks).toMatchObject({ data: { terms: [{ key: "1" }] }, status: "ready" });

    const days = await ready(askSchool(seeStudentDays, ana()));

    expect.soft(days.days.some(({ date }) => date === "2026-12-01")).toBe(true);

    const teachers = await ready(askSchool(seeTeachers, ana()));

    expect.soft(teachers.map(({ name }) => name)).toStrictEqual(["Grace Lin"]);
  });

  it("lets her family say she's ill tomorrow", async () => {
    await signInToSchool(mother);

    await expect(
      changeSchool(announceAbsence, {
        ...ana(),
        endsOn: "2026-12-03",
        reason: "sick",
        startsOn: "2026-12-03",
        words: "",
      }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("has her once on the team's list, in the class she's in", async () => {
    await ready(changeSchool(addToTalk, { ...ana(), words: "Quiet lately" }));
    const { schoolId } = school;
    const { talks } = await ready(openSchoolRecord(seeToTalk, { schoolId }));

    expect
      .soft(
        talks.map(({ className, ownerIds }) => ({
          className,
          hers: ownerIds.includes(school.personId(GRACE)),
        })),
      )
      .toStrictEqual([{ className: "6A", hers: true }]);

    await expect(openSchoolRecord(countToTalk, { schoolId })).resolves.toMatchObject({
      data: { waiting: 1 },
    });
  });

  it("gives her this year's subjects and nothing of the next", async () => {
    await signInWithSchoolSession({ ...ana(), schoolId: school.schoolId });
    const mine = await ready(askSchool(listMyWork, {}));

    expect.soft(mine.classId).toBe(school.classId("6A"));
    expect.soft(mine.subjects.map(({ key }) => key)).toStrictEqual(["math"]);
  });
});
