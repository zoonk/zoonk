import { userFixture } from "@zoonk/testing/fixtures/users";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { signInToSchool } from "../_test-utils/sign-in";
import { makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listClassTests } from "./class-tests";
import { giveTest } from "./give-test";
import { seeTestPaper } from "./see-paper";

const list = async () =>
  (await ready(askSchool(listClassTests, {}))).tests.map(({ id, needs }) => [id, needs]);

describe("the tests of a teacher's classes", () => {
  it("has one somebody else made, as what it needs from being made to being graded", async () => {
    const teacher = await userFixture({ name: "Grace Lin" });
    const school = await makeTestSchool({ staff: [toMathTeacher(teacher.email)] });
    const today = getIsoDay({ now: new Date(), timeZone: "America/Chicago" });

    // The principal's, whose teacher never pressed anything.
    const toFinish = await school.draft();
    const toGrade = await school.draft();
    const assignmentId = toGrade;

    await ready(
      changeSchool(giveTest, { assignmentId, when: { day: today, ends: null, starts: null } }),
    );

    await signInToSchool(teacher);

    await expect(list()).resolves.toStrictEqual([
      [toFinish, "toFinish"],
      [toGrade, "toGrade"],
    ]);
  });
});

describe("a test on paper", () => {
  it("shows its teacher, before it's given, the page its students then get", async () => {
    const school = await makeTestSchool();
    const assignmentId = await school.draft();
    const read = () => ready(askSchool(seeTestPaper, { assignmentId }));

    const before = await read();

    expect(before.sheets).toStrictEqual([]);
    expect(before.printed.A).toHaveLength(3);

    await ready(changeSchool(giveTest, { assignmentId, when: null }));

    await expect(read()).resolves.toMatchObject({ printed: before.printed });
  });
});
