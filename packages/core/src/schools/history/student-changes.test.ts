import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { saveMarks } from "../marks/save-marks";
import { exportHistory, seeHistory } from "./see-history";

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const BLANK = { is: "blank" } as const;
const DAY = "2026-10-01";
const mark = (value: number) => ({ is: "mark", value }) as const;

async function ready<T>(answer: Promise<{ status: string } | { data: T; status: "ready" }>) {
  const result = await answer;

  if (!("data" in result)) {
    throw new Error(JSON.stringify(result));
  }

  return result.data;
}

describe("whose grade and attendance the history says changed", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let teacher: Awaited<ReturnType<typeof userFixture>>;
  let principal: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${DAY}T18:00:00Z`));
    teacher = await userFixture({ name: "Grace Lin" });
    principal = await userFixture({ name: "Dana Cole" });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math"] }],
      place: "US-OR",
      staff: [
        { email: teacher.email, name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" },
        { email: principal.email, name: ["Dana", "Cole"], role: "principal" },
      ],
      timeZone: "America/Los_Angeles",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const find = async (name: string) => {
    const sessionId = await signInToSchool(principal);
    await recordSecondStep({ sessionId, userId: principal.id });
    const { schoolId } = school;

    const { rows } = await ready(
      askSchool(seeHistory, { after: null, kind: null, name, schoolId }),
    );

    return rows;
  };

  it("names each student and test of several grades saved at once, and finds one by name", async () => {
    const classSubjectId = school.subjectId("6A", "math");
    await signInToSchool(teacher);

    const [columnId = ""] = await writeColumns(school, [
      { className: "6A", marks: [], subject: "math", termKey: "1", title: "Ratios test" },
    ]);

    const place = (name: readonly [string, string]) => ({
      columnId,
      enrollmentId: school.enrollmentId(name),
    });

    await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [
          { ...place(AVA), typed: mark(90), was: BLANK },
          { ...place(BEN), typed: mark(40), was: BLANK },
        ],
      }),
    );

    await ready(
      changeSchool(saveMarks, {
        classSubjectId,
        marks: [{ ...place(BEN), typed: mark(50), was: mark(40) }],
      }),
    );

    await expect(find("")).resolves.toMatchObject([
      { students: [{ after: 50, before: 40, name: "Ben Ito", title: "Ratios test" }] },
      { students: [{ name: "Ava Moss" }, { name: "Ben Ito" }] },
    ]);

    await expect(find("ito")).resolves.toMatchObject([
      { students: [{ after: 50, before: 40 }] },
      { students: [{ after: 40, before: "", name: "Ben Ito" }] },
    ]);

    await expect(find("moss")).resolves.toHaveLength(1);

    const { rows } = await ready(
      changeSchool(exportHistory, { day: DAY, schoolId: school.schoolId }),
    );

    expect(rows.at(-1)?.at(-1)).toContain('{"student":"Ben Ito","of":"Ratios test","is":"50"}');
  });

  it("says an attendance in the words of its place, and finds only who changed in it", async () => {
    const classId = school.classId("6A");
    await signInToSchool(teacher);

    const say = async (codes: Record<string, string>) => {
      const { revision, students } = await ready(askSchool(seeRoll, { classId, day: DAY }));

      await ready(
        changeSchool(takeAttendance, {
          by: school.personId(["Grace", "Lin"]),
          classId,
          classSubjectId: null,
          day: DAY,
          marks: Object.entries(codes).map(([enrollmentId, code]) => ({ code, enrollmentId })),
          seen: {
            marks: students.flatMap(({ code, enrollmentId }) =>
              code && revision > 0 ? [{ code, enrollmentId }] : [],
            ),
            revision,
            students: students.map(({ enrollmentId }) => enrollmentId),
          },
          slot: 1,
          takenAt: new Date().toISOString(),
        }),
      );
    };

    const [ava, ben] = [school.enrollmentId(AVA), school.enrollmentId(BEN)];
    await say({ [ava]: "unexcused", [ben]: "unexcused" });
    await say({ [ava]: "unexcused", [ben]: "tardy" });

    const bens = await find("ito");

    expect(bens).toMatchObject([
      { students: [{ name: "Ben Ito" }] },
      { students: [{ name: "Ben Ito" }] },
    ]);

    expect(bens[0]?.students[0]?.after).toMatchObject({ en: "Tardy" });
    expect(bens[0]?.students[0]?.before).toMatchObject({ en: "Absent" });
    await expect(find("moss")).resolves.toHaveLength(1);
  });
});
