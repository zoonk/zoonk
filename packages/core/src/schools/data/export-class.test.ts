import { randomUUID } from "node:crypto";
import { and, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { seal } from "../access/seal";
import { recordSecondStep } from "../access/second-step";
import { exportAttendance, exportStudents } from "./export-class";

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const MAYA = ["Maya", "Moss"] as const;
const PAUL = ["Paul", "Moss"] as const;
const DAYS = ["2026-09-08", "2026-09-10"] as const;

describe("a class as a spreadsheet", () => {
  let school: OneSchool;
  let office: Awaited<ReturnType<typeof userFixture>>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-10-01T18:00:00Z"), toFake: ["Date"] });
    office = await userFixture({ name: "Olga Rossi" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math", "science"] },
        { grade: "6", name: "6B", students: [["Noah", "Reyes"]], subjects: ["math"] },
      ],
      families: [
        { children: [{ maySee: true, name: AVA }], name: MAYA, relation: "mother" },
        { children: [{ maySee: false, name: AVA }], name: PAUL, relation: "father" },
      ],
      staff: [
        { email: office.email, name: ["Olga", "Rossi"], role: "office" },
        { name: ["Grace", "Lin"], place: { inClass: "6A" }, role: "teacher" },
        { name: ["Iris", "Bell"], place: { inClass: "6A", subject: "science" }, role: "teacher" },
      ],
    });

    const sessionId = await signInToSchool(office);
    await recordSecondStep({ sessionId, userId: office.id });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("has a line for each student and one column for each time, whoever teaches what", async () => {
    const classId = school.classId("6A");
    const [ava, ben] = [school.enrollmentId(AVA), school.enrollmentId(BEN)];

    await school.within(async (db) => {
      const rolls = DAYS.map((day) => ({
        classId,
        day: parseIsoDay(day),
        expected: [ava, ben],
        id: randomUUID(),
        takenAt: parseIsoDay(day),
      }));

      await db.insert(tables.attendanceRolls).values(rolls);

      await db
        .insert(tables.attendanceMarks)
        .values({
          classId,
          code: "unexcused",
          enrollmentId: ava,
          meaning: "unexcused",
          rollId: rolls[1]?.id ?? "",
        });
    });

    const { students, times } = await ready(
      changeSchool(exportAttendance, { classId, classSubjectId: null, term: "year" }),
    );

    const [first, second] = DAYS.map((day) =>
      times.flatMap((time, index) => (time.day === day ? [index] : [])),
    );

    expect([first, second]).toMatchObject([[expect.any(Number)], [expect.any(Number)]]);

    const lineOf = (name: string) => {
      const line = students.find((one) => one.name.startsWith(name));
      return [line?.cells[first?.[0] ?? -1], line?.cells[second?.[0] ?? -1], line?.missed];
    };

    expect(students).toHaveLength(2);
    expect(lineOf("Ava")).toStrictEqual(["•", "A", 1]);
    expect(lineOf("Ben")).toStrictEqual(["•", "•", 0]);

    // A school keeps a year's attendance once the year is over.
    await school.within((db) => db.update(tables.schoolYears).set({ state: "closed" }));

    await expect(
      ready(changeSchool(exportAttendance, { classId, classSubjectId: null, term: "year" })),
    ).resolves.toStrictEqual({ students, times });
  });

  it("lists who is in the class, and only adults who may still hear about them", async () => {
    const classId = school.classId("6A");
    const avaId = school.personId(AVA);

    await school.within(async (db) => {
      await db
        .update(tables.schoolPeople)
        .set({ birthDate: parseIsoDay("2015-04-09"), homeAddress: seal("12 Elm St") })
        .where(eq(tables.schoolPeople.id, avaId));

      await db
        .update(tables.guardians)
        .set({ getsMessages: false })
        .where(
          and(
            eq(tables.guardians.childId, avaId),
            eq(tables.guardians.adultId, school.personId(PAUL)),
          ),
        );
    });

    await school.within((db) =>
      db.insert(tables.contacts).values([
        { address: "+15035550123", channel: "text", personId: school.personId(MAYA) },
        {
          address: "+15035550199",
          channel: "text",
          personId: school.personId(MAYA),
          stoppedAt: new Date(),
        },
      ]),
    );

    const { rows } = await ready(changeSchool(exportStudents, { classId }));
    const ava = rows.find((row) => row.includes("Ava"));

    expect(rows).toHaveLength(2);
    expect(ava).toStrictEqual(expect.arrayContaining(["Moss", "Ava", "2015-04-09", "12 Elm St"]));
    expect(ava?.at(-1)).toContain("Maya Moss (mother)");
    expect(ava?.at(-1)).toContain("+15035550123");
    expect(JSON.stringify(rows)).not.toMatch(/Paul|Noah|5550199/u);

    const history = await school.within((db) =>
      db.query.schoolHistories.findMany({ where: { capability: "exportStudents" } }),
    );

    expect(history).toMatchObject([{ actorName: "Olga Rossi", classId }]);
  });
});
