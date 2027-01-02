import { eq, foundRow, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool } from "../access/run-school-capability";
import { type SeededName } from "../seed/seeded-ids";
import { type SchoolDay, seeSchoolDay } from "./see-school-day";

const TUESDAY = "2026-09-08";
const FRIDAY = "2026-09-04";
/** 8:20 in Chicago. */
const MORNING = new Date("2026-09-08T13:20:00Z");

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const CHLOE = ["Chloe", "Adeyemi"] as const;
const NOAH = ["Noah", "Reyes"] as const;

type Mark = readonly [SeededName, "excused" | "late" | "notExpected" | "unexcused"];

describe("a school's day", () => {
  let school: OneSchool;

  function takeRoll({
    className,
    day,
    marks = [],
    slot = 1,
    students,
  }: {
    className: string;
    day: string;
    marks?: readonly Mark[];
    slot?: number;
    students: readonly SeededName[];
  }) {
    const classId = school.classId(className);

    return school.within(async (db) => {
      const roll = await db
        .insert(tables.attendanceRolls)
        .values({
          classId,
          day: parseIsoDay(day),
          expected: students.map((name) => school.enrollmentId(name)),
          slot,
          takenAt: MORNING,
        })
        .returning()
        .then(foundRow);

      if (marks.length > 0) {
        await db
          .insert(tables.attendanceMarks)
          .values(
            marks.map(([name, meaning]) => ({
              classId,
              code: meaning,
              enrollmentId: school.enrollmentId(name),
              meaning,
              rollId: roll.id,
            })),
          );
      }
    });
  }

  async function see(): Promise<SchoolDay> {
    const answer = await askSchool(seeSchoolDay, { schoolId: school.schoolId });

    if (answer.status !== "ready") {
      throw new Error(`Expected the day, got ${answer.status}`);
    }

    return answer.data;
  }

  const countUnexplained = async () => {
    const { classes } = await see();
    return classes.find(({ name }) => name === "6A")?.unexplained;
  };

  beforeAll(async () => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN, CHLOE], subjects: ["math"] },
        { grade: "7", name: "7B", students: [NOAH], subjects: ["math"] },
      ],
      staff: [
        { name: ["Grace", "Lin"], place: { inClass: "7B" }, role: "teacher" },
        {
          endedAt: new Date("2026-09-12T05:00:00Z"),
          name: ["Sam", "Weiss"],
          place: { inClass: "7B" },
          role: "substitute",
        },
      ],
    });
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
    await school.signIn();
  });

  it("counts each student once, only in the classes that said, and names the ones that didn't", async () => {
    await takeRoll({
      className: "7B",
      day: FRIDAY,
      marks: [[NOAH, "unexcused"]],
      students: [NOAH],
    });

    // Ava missed only the first of two lessons, Ben both, and nobody waited for Chloe.
    await takeRoll({
      className: "6A",
      day: TUESDAY,
      marks: [
        [AVA, "unexcused"],
        [BEN, "excused"],
        [CHLOE, "notExpected"],
      ],
      students: [AVA, BEN, CHLOE],
    });

    await takeRoll({
      className: "6A",
      day: TUESDAY,
      marks: [
        [BEN, "unexcused"],
        [CHLOE, "notExpected"],
      ],
      slot: 2,
      students: [AVA, BEN, CHLOE],
    });

    const day = await see();

    expect(day).toMatchObject({ came: { here: 1, of: 2 }, day: TUESDAY });

    // Nobody gave 7B a timetable, so it's late ten minutes after nine by the school's clock.
    expect(day.classes).toMatchObject([
      { came: { here: 1, of: 2 }, missing: [{ name: "Ben Ito" }], name: "6A", untaken: [] },
      {
        came: null,
        missing: [],
        name: "7B",
        untaken: [{ lateAt: "2026-09-08T14:10:00.000Z", teacher: "Sam Weiss" }],
      },
    ]);
  });

  it("counts who's away until somebody at school knows why", async () => {
    const absence = await school.within((db) =>
      db
        .insert(tables.absences)
        .values({
          day: parseIsoDay(TUESDAY),
          personId: school.personId(BEN),
          state: "asked",
          story: [{ at: MORNING.toISOString(), personId: null, step: "away" }],
        })
        .returning()
        .then(foundRow),
    );

    await expect(countUnexplained()).resolves.toBe(1);

    await school.within((db) =>
      db
        .update(tables.absences)
        .set({ state: "closed" })
        .where(eq(tables.absences.id, absence.id))
        .returning()
        .then(foundRow),
    );

    await expect(countUnexplained()).resolves.toBe(0);
  });

  it("asks a class with a timetable ten minutes after its first lesson begins", async () => {
    await school.within((db) =>
      db
        .update(tables.classSubjects)
        .set({ meets: [1, 2, 3, 4, 5].map((day) => ({ day, ends: "08:50", starts: "08:00" })) })
        .where(eq(tables.classSubjects.id, school.subjectId("7B", "math")))
        .returning()
        .then(foundRow),
    );

    const { classes } = await see();

    expect(classes.find(({ name }) => name === "7B")).toMatchObject({
      untaken: [{ lateAt: "2026-09-08T13:10:00.000Z" }],
    });
  });

  it("shows the last day there was on a day without classes", async () => {
    vi.setSystemTime(new Date("2026-09-06T15:00:00Z"));
    const { classes, day } = await see();
    vi.setSystemTime(MORNING);

    expect(day).toBe(FRIDAY);

    expect(classes).toMatchObject([
      { came: null, name: "6A", untaken: [{ slot: 1 }] },
      { came: { here: 0, of: 1 }, missing: [{ name: "Noah Reyes" }], name: "7B", untaken: [] },
    ]);
  });
});
