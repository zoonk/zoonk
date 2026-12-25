import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listRollSlots } from "../attendance/roll-slots";
import { seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { readClassDays } from "../day/read-class";
import { readYear } from "../years/saved-year";
import { closeClassYear, seePapers } from "./papers";

const SILAS = ["Silas", "Greer"] as const;
const PIA = ["Pia", "Kowal"] as const;
const GRACE = ["Grace", "Lin"] as const;
const PAULA = ["Paula", "Nadar"] as const;
const A_WHOLE_YEAR_MS = 60_000;

async function readStudent(school: OneSchool, className: string) {
  const { facts } = await ready(askSchool(seePapers, { classId: school.classId(className) }));
  const student = facts.students.find(({ personId }) => personId === school.personId(SILAS));

  if (!student) {
    throw new Error("He isn't in that class's papers.");
  }

  return student;
}

describe("attendance in a year's result", { timeout: A_WHOLE_YEAR_MS }, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts the lessons missed in the class a student left, in each subject", async () => {
    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [SILAS], subjects: ["math", "portuguese"] },
        { grade: "6", name: "6B", students: [PIA], subjects: ["math", "portuguese"] },
      ],
      place: "BR",
      year: 2026,
    });

    const { rules } = await school.within((db) => readYear(db, school.yearId));
    vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));
    const movedOn = addIsoDays({ day: rules.starts, days: 60 });
    const later = randomUUID();

    const taught = (className: string, enrollmentId: string, from: string, missed: number) =>
      Array.from({ length: 10 }, (_, index) => ({
        classId: school.classId(className),
        classSubjectId: school.subjectId(className, "math"),
        day: new Date(addIsoDays({ day: from, days: index })),
        expected: [enrollmentId],
        id: randomUUID(),
        isMissed: index < missed,
      }));

    await school.within(async (db) => {
      const before = foundRow(
        await db
          .update(tables.enrollments)
          .set({ endsOn: new Date(addIsoDays({ day: movedOn, days: -1 })) })
          .where(eq(tables.enrollments.id, school.enrollmentId(SILAS)))
          .returning(),
      );

      await db
        .insert(tables.enrollments)
        .values({
          ...before,
          classId: school.classId("6B"),
          endsOn: null,
          id: later,
          number: null,
          startsOn: new Date(movedOn),
        });

      const rolls = [
        ...taught("6A", before.id, rules.starts, 4),
        ...taught("6B", later, movedOn, 1),
      ];

      await db
        .insert(tables.attendanceRolls)
        .values(
          rolls.map(({ classId, classSubjectId, day, expected, id }) => ({
            classId,
            classSubjectId,
            day,
            expected,
            id,
            takenAt: day,
          })),
        );

      await db
        .insert(tables.attendanceMarks)
        .values(
          rolls.flatMap(({ classId, expected, id, isMissed }) =>
            isMissed
              ? expected.map((enrollmentId) => ({
                  classId,
                  code: "falta",
                  enrollmentId,
                  meaning: "unexcused" as const,
                  rollId: id,
                }))
              : [],
          ),
        );
    });

    const { absences, subjects } = await readStudent(school, "6B");

    expect(absences).toBe(5);
    expect(subjects.find(({ id }) => id === school.subjectId("6B", "math"))?.absences).toBe(5);
  });

  it("works a closed year out again once whoever may change it puts its attendance right", async () => {
    const className = "Blue";
    const teacher = await userFixture({ name: "Grace Lin" });

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: className, students: [SILAS], subjects: ["math"] }],
      staff: [
        {
          email: teacher.email,
          name: GRACE,
          place: { inClass: className, subject: "math" },
          role: "teacher",
        },
      ],
      year: 2026,
    });

    const classId = school.classId(className);
    const { rules } = await school.within((db) => readYear(db, school.yearId));
    const termKeys = rules.terms.map(({ key }) => key);
    vi.setSystemTime(new Date(`${rules.ends}T20:00:00Z`));

    await writeDays({
      className,
      days: 20,
      missed: [[SILAS, 8]],
      rules,
      school,
      students: [SILAS],
    });

    await writeColumns(
      school,
      termKeys.map((termKey) => ({ className, marks: [[SILAS, 90]], subject: "math", termKey })),
    );

    await closeTerms({ className, school, subject: "math", termKeys });
    await ready(changeSchool(closeClassYear, { classId }));

    // 12 of 20 days, under the 75% that even a plan needs.
    await expect(readStudent(school, className)).resolves.toMatchObject({ outcome: "failed" });

    const schoolClass = await school.within((db) => readClassDays({ classId, db }));
    const first = rules.terms.at(-1)?.starts ?? "";

    const missed = Array.from({ length: 8 }, (_, index) =>
      addIsoDays({ day: first, days: index }),
    ).filter((date) => listRollSlots({ ...schoolClass, date }).length > 0);

    /** Says he was there on each of those days, until somebody else has to. */
    const sayHere = async (by: typeof GRACE | typeof PAULA) => {
      for (const day of missed) {
        // oxlint-disable-next-line no-await-in-loop -- One day after another, as somebody would.
        const roll = await ready(askSchool(seeRoll, { classId, day, slot: 1 }));

        // oxlint-disable-next-line no-await-in-loop -- As above.
        const saved = await changeSchool(takeAttendance, {
          by: school.personId(by),
          classId,
          classSubjectId: null,
          day,
          marks: [],
          seen: {
            marks: roll.students.flatMap(({ code, enrollmentId }) =>
              code ? [{ code, enrollmentId }] : [],
            ),
            revision: roll.revision,
            students: roll.students.map(({ enrollmentId }) => enrollmentId),
          },
          slot: 1,
          takenAt: new Date().toISOString(),
        });

        if (saved.status !== "ready") {
          return saved;
        }
      }

      return null;
    };

    await signInToSchool(teacher);

    await expect(sayHere(GRACE)).resolves.toStrictEqual({
      reason: "someoneAbove",
      status: "refused",
    });

    await school.signIn();

    await expect(readStudent(school, className)).resolves.toMatchObject({ outcome: "failed" });
    await expect(sayHere(PAULA)).resolves.toBeNull();

    // 17 of 20 days: under the 90% that passes, and enough for a plan.
    await expect(readStudent(school, className)).resolves.toMatchObject({ outcome: "plan" });
  });
});
