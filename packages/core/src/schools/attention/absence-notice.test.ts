import { foundRow, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool } from "../_test-utils/term-marks";
import { openSchoolRecord } from "../access/run-school-capability";
import { seeAbsenceNotice } from "./absence-notice";
import { seeToTalk } from "./see-to-talk";

const ANA = ["Ana", "Prado"] as const;
const CAIO = ["Caio", "Sá"] as const;
/** Three weeks of October, when this school first took attendance. */
const DAYS = [5, 6, 7, 8, 9, 13, 14, 15, 16, 19, 20, 21, 22, 23, 26];

describe("the letter about a student who missed too much", () => {
  let school: OneSchool;

  beforeAll(async () => {
    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA, CAIO], subjects: ["math"] }],
      place: "BR",
      staff: [],
      timeZone: "America/Sao_Paulo",
    });
  });

  beforeEach(() => school.signIn());

  it("reads the law's line against the whole year, though attendance began in October", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-26T15:00:00Z"), toFake: ["Date"] });

    // Ana is away once, and Caio for most of it.
    const days = DAYS.map((day, index) => ({
      away: [...(index === 0 ? [ANA] : []), ...(index < 12 ? [CAIO] : [])].map((name) => ({
        code: "falta",
        enrollmentId: school.enrollmentId(name),
        meaning: "unexcused" as const,
      })),
      day: parseIsoDay(`2026-10-${String(day).padStart(2, "0")}`),
    }));

    await school.within(async (db) => {
      for (const { away, day } of days) {
        const classId = school.classId("6A");

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const { id: rollId } = await db
          .insert(tables.attendanceRolls)
          .values({
            classId,
            day,
            expected: [school.enrollmentId(ANA), school.enrollmentId(CAIO)],
            takenAt: new Date(),
          })
          .returning()
          .then(foundRow);

        if (away.length > 0) {
          // oxlint-disable-next-line no-await-in-loop -- As above.
          await db
            .insert(tables.attendanceMarks)
            .values(away.map((mark) => ({ ...mark, classId, rollId })));
        }
      }
    });

    const seen = await openSchoolRecord(seeToTalk, { schoolId: school.schoolId });
    vi.useRealTimers();

    expect(
      seen.status === "ready" &&
        seen.data.talks.map(({ name, reasons }) => [name, reasons.map(({ is }) => is)]),
    ).toStrictEqual([["Caio Sá", ["awayOften"]]]);
  });

  it("says which days its numbers are of", async () => {
    // Two lessons of one day are one day.
    await school.within((db) =>
      db
        .insert(tables.attendanceRolls)
        .values({
          classId: school.classId("6A"),
          day: parseIsoDay("2026-10-26"),
          expected: [school.enrollmentId(CAIO)],
          slot: 2,
          takenAt: new Date(),
        })
        .returning()
        .then(foundRow),
    );

    await expect(
      openSchoolRecord(seeAbsenceNotice, { personId: school.personId(CAIO) }),
    ).resolves.toMatchObject({
      data: {
        absences: { value: 12 },
        counted: { days: DAYS.length, from: "2026-10-05", to: "2026-10-26" },
      },
      status: "ready",
    });
  });

  it("tells only what was done about absences this year", async () => {
    const now = new Date();
    const personId = school.personId(ANA);
    const talk = { createdAt: now, personId, seen: [] };

    await school.within((db) =>
      db.insert(tables.concerns).values([
        { ...talk, nextStep: "Only planned", why: "awayOften" },
        { ...talk, lookAgainOn: now, nextStep: "About their marks", why: "marksFell" },
        { ...talk, lookAgainOn: now, nextStep: "What somebody said", why: "teamTalk" },
        {
          ...talk,
          lookAgainOn: now,
          nextStep: "Met the family",
          seen: [{ is: "tried", step: "Called home" }],
          why: "nearMinimum",
        },
        {
          ...talk,
          closedAt: now,
          createdAt: new Date("2025-06-02"),
          helped: true,
          nextStep: "Last year",
          why: "nearMinimum",
        },
      ]),
    );

    await expect(openSchoolRecord(seeAbsenceNotice, { personId })).resolves.toMatchObject({
      data: { done: { steps: ["Called home", "Met the family"] } },
      status: "ready",
    });
  });
});
