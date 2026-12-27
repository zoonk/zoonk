import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool } from "../_test-utils/sign-in";
import { ANA, BO, CY, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeOwnResults } from "../ask/see-own-results";
import { seeOwnTest } from "../marks/see-own-test";
import { seeResults } from "../results/see-results";
import { seeAssignment } from "../work/see-class-work";
import { saveSheet } from "./save-sheet";
import { seeStudentTest } from "./see-student-test";
import { seeTest } from "./see-test";
import { shareTest } from "./share-test";
import { readTestRules } from "./test-rules";

const MORE = [
  ["Eli", "Novak"],
  ["Fay", "Ito"],
] as const;

const DURING = new Date("2026-09-15T15:00:00Z");
/** The last day's evening in Chicago, already the next day in UTC. */
const LAST_EVENING = new Date("2026-09-19T03:00:00Z");
const DAY_AFTER = new Date("2026-09-19T15:00:00Z");

const NOTHING = { mine: null, results: [], score: null, sheet: null, wrong: 0 };

describe("a test many classes take, until its last day ends", () => {
  let school: TestSchool;
  let assignmentId: string;
  let teacher: Awaited<ReturnType<typeof userFixture>>;
  let counselor: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    forbidAi();
    teacher = await userFixture({ name: "Grace Lin" });
    counselor = await userFixture({ name: "Noor Haddad" });

    school = await makeTestSchool({
      more: MORE,
      staff: [
        toMathTeacher(teacher.email),
        {
          email: counselor.email,
          name: ["Noor", "Haddad"],
          place: { inClass: "6A" },
          role: "counselor",
        },
      ],
    });

    // In this school a counselor sees a class's work, and teaches nothing in it.
    await setSettings(school.schoolId, {
      roles: {
        counselor: { access: { learning: "see", marks: "see", people: "see", work: "see" } },
      },
    });

    freezeClock(DURING);
    assignmentId = await school.give();

    const sheets = await Promise.all(
      [ANA, BO, CY, ...MORE].map((name) => school.fill(assignmentId, name, { wrong: [0] })),
    );

    await Promise.all(sheets.map((sheet) => ready(changeSchool(saveSheet, sheet))));

    await school.within(async (db) => {
      const { rules } = foundRow(
        await db.query.assignments.findFirst({ where: { id: assignmentId } }),
      );

      await db
        .update(tables.assignments)
        .set({
          resultsAt: DURING,
          roundTestId: randomUUID(),
          rules: {
            ...readTestRules(rules),
            window: { firstDay: "2026-09-14", lastDay: "2026-09-18" },
          },
        })
        .where(eq(tables.assignments.id, assignmentId));
    });
  });

  /** What whoever is signed in reads of it, one way in after another. */
  const look = async () => {
    const about = { schoolId: school.schoolId, termKey: null };
    const classSubjectId = school.subjectId("6A", "math");
    const enrollmentId = school.enrollmentId(ANA);

    const results = await askSchool(seeResults, { ...about, measure: "answers" });
    const { students } = await ready(askSchool(seeAssignment, { assignmentId }));

    const { parts } = await ready(
      askSchool(seeOwnResults, { classSubjectId, measure: "answers", termKey: null }),
    );

    const sheet = await askSchool(seeStudentTest, { assignmentId, enrollmentId });

    return {
      mine: parts[0]?.share ?? null,
      results:
        results.status === "ready" ? (results.data?.cells.map(({ share }) => share) ?? []) : [],
      score: (await school.scoreOf(assignmentId, ANA)) ?? null,
      sheet: sheet.status === "ready" ? (sheet.data?.score ?? null) : null,
      wrong: students.reduce((sum, { wrong }) => sum + wrong, 0),
    };
  };

  const score = { got: 2, of: 3, waiting: 0 };
  // The list of what a class was given never says how a test went, to anybody: only its own page does.
  const everything = { mine: 0.67, score, sheet: score, wrong: 0 };

  it("says only who finished to whoever leads the school, and everything to its teacher", async () => {
    vi.setSystemTime(LAST_EVENING);

    await expect(look()).resolves.toStrictEqual(NOTHING);

    const { students } = await ready(askSchool(seeTest, { assignmentId }));

    expect(students.map(({ state }) => state)).toStrictEqual(students.map(() => "done"));

    await signInToSchool(counselor);

    await expect(look()).resolves.toStrictEqual(NOTHING);

    await signInToSchool(teacher);
    // The whole school's results are nobody's page who only teaches there.

    await expect(look()).resolves.toStrictEqual({ ...everything, results: [] });

    await school.signIn();
    vi.setSystemTime(DAY_AFTER);

    await expect(look()).resolves.toStrictEqual({ ...everything, results: [0.67] });
  });

  it("reaches no student early, even when its teacher tries", async () => {
    const own = () =>
      school.asStudent(ANA, () =>
        askSchool(seeOwnTest, { assignmentId, personId: school.personId(ANA) }),
      );

    await expect(changeSchool(shareTest, { assignmentId })).resolves.toMatchObject({
      reason: "notOver",
      status: "refused",
    });

    await expect(own()).resolves.toMatchObject({ data: null, status: "ready" });

    vi.setSystemTime(DAY_AFTER);
    await school.signIn();

    await expect(own()).resolves.toMatchObject({ data: { outOf: 3, points: 2 } });
  });
});
