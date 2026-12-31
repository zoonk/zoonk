import { eq, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { toSeen } from "../_test-utils/seen-roll";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { seeClass } from "./see-class";

const TUESDAY = 2;
const LIA = ["Lia", "Prado"] as const;
const CAIO = ["Caio", "Reis"] as const;

const at = (time: string) =>
  vi.useFakeTimers({ now: new Date(`2026-09-08T${time}:00-03:00`), toFake: ["Date"] });

describe("a class's attendance on its page", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // Read as the class's own, the last lesson's count would say this one was taken, and nobody would take it.
  it("is the lesson that's on, and not the one before it", async () => {
    at("08:05");

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [LIA, CAIO], subjects: ["math", "science"] }],
      place: "BR",
      timeZone: "America/Sao_Paulo",
    });

    const classId = school.classId("6A");

    await school.within(async (db) => {
      const times = { math: ["08:00", "08:50"], science: ["10:00", "10:50"] } as const;

      for (const [subject, [starts, ends]] of Object.entries(times)) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await db
          .update(tables.classSubjects)
          .set({ meets: [{ day: TUESDAY, ends, starts }] })
          .where(eq(tables.classSubjects.id, school.subjectId("6A", subject)));
      }
    });

    const see = async () => (await ready(askSchool(seeClass, { classId }))).attendance;

    const math = { day: "2026-09-08", slot: 480 };

    await expect(see()).resolves.toStrictEqual({ ...math, taken: null });

    const roll = await ready(askSchool(seeRoll, { classId }));

    await ready(
      changeSchool(takeAttendance, {
        by: roll.seenBy,
        classId,
        classSubjectId: roll.slot?.classSubjectId ?? null,
        day: roll.day,
        marks: [{ code: roll.codes[0]?.key ?? "", enrollmentId: school.enrollmentId(CAIO) }],
        seen: toSeen(roll),
        slot: math.slot,
        takenAt: new Date().toISOString(),
      }),
    );

    await expect(see()).resolves.toStrictEqual({ ...math, taken: { here: 1, of: 2 } });

    at("10:05");

    await expect(see()).resolves.toStrictEqual({ day: math.day, slot: 600, taken: null });

    vi.setSystemTime(new Date("2026-09-09T10:05:00-03:00"));

    await expect(see()).resolves.toBeNull();
  });
});
