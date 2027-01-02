import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { takeAttendance } from "../attendance/take-attendance";
import { forgetOldRecords } from "../data/forget-old-records";
import { dropLateChange, keepLateChange, seeLateChanges } from "./late-changes";

const DAY = "2026-09-08";
const NEXT_MORNING = new Date("2026-09-09T14:00:00Z");

const inDays = (days: number) => new Date(NEXT_MORNING.getTime() + days * MS_PER_DAY);

describe("attendance a phone sends after its person left", () => {
  let world: SchoolWorld;

  /** Taken with no signal on their last day, and sent the next morning. */
  const sendLate = (code: string) =>
    world.as("substitute", () =>
      changeSchool(
        takeAttendance,
        {
          by: world.staffId("substitute"),
          classId: world.home.classId,
          classSubjectId: null,
          day: DAY,
          marks: [{ code, enrollmentId: world.home.enrollmentId }],
          seen: { marks: [], revision: 0, students: [world.home.enrollmentId] },
          slot: 1,
          takenAt: "2026-09-08T14:00:00.000Z",
        },
        { key: randomUUID() },
      ),
    );

  const see = () =>
    world.as("office", () => askSchool(seeLateChanges, { schoolId: world.home.schoolId }));

  async function findId(): Promise<string> {
    const seen = await see();
    return seen.status === "ready" ? (seen.data[0]?.id ?? "") : "";
  }

  const listMarks = () =>
    workInSchool(world.home.schoolId, ({ db }) =>
      db.query.attendanceMarks.findMany({ with: { roll: true } }),
    );

  const answerAs = (change: typeof dropLateChange, id: string) =>
    world.as("office", () => changeSchool(change, { id, schoolId: world.home.schoolId }));

  const setYear = (state: "closed" | "open") =>
    workInSchool(world.home.schoolId, ({ db }) => db.update(tables.schoolYears).set({ state }));

  beforeAll(async () => {
    vi.useFakeTimers({ now: NEXT_MORNING, toFake: ["Date"] });
    world = await makeSchoolWorld();

    await workInSchool(world.home.schoolId, ({ db }) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date("2026-09-08T23:00:00Z") })
        .where(eq(tables.schoolRoles.personId, world.staffId("substitute"))),
    );
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: NEXT_MORNING, toFake: ["Date"] });
  });

  it("waits for the office, which reads who was away and keeps it once", async () => {
    await expect(sendLate("unexcused")).resolves.toStrictEqual({ status: "held" });
    await expect(listMarks()).resolves.toHaveLength(0);

    await expect(see()).resolves.toMatchObject({
      data: [{ away: [expect.any(String)], day: DAY, late: [] }],
    });

    const id = await findId();

    const answers = [await answerAs(keepLateChange, id), await answerAs(keepLateChange, id)];

    expect(answers).toMatchObject([
      { status: "ready" },
      { reason: "alreadyAnswered", status: "refused" },
    ]);

    await expect(listMarks()).resolves.toMatchObject([
      {
        code: "unexcused",
        enrollmentId: world.home.enrollmentId,
        roll: { takenById: world.staffId("office") },
      },
    ]);

    await expect(see()).resolves.toMatchObject({ data: [] });
  });

  it("isn't kept in a year that closed meanwhile, and can still be thrown away", async () => {
    await sendLate("excused");
    const id = await findId();

    await setYear("closed");

    await expect(answerAs(keepLateChange, id)).resolves.toStrictEqual({
      reason: "yearClosed",
      status: "refused",
    });

    await expect(answerAs(dropLateChange, id)).resolves.toMatchObject({ status: "ready" });

    await expect(see()).resolves.toMatchObject({ data: [] });

    await setYear("open");
  });

  it("goes by itself after thirty days", async () => {
    await sendLate("excused");
    const { schoolId } = world.home;
    await forgetOldRecords({ now: inDays(29), schoolId });

    await expect(see()).resolves.toMatchObject({ data: [{ day: DAY }] });

    await forgetOldRecords({ now: inDays(31), schoolId });

    await expect(see()).resolves.toMatchObject({ data: [] });
  });

  it("stays longer while a court asks for the records of a student in it", async () => {
    await sendLate("excused");
    const { personId, schoolId } = world.home;

    await workInSchool(schoolId, ({ db }) =>
      db
        .insert(tables.recordHolds)
        .values({ askedBy: "A court", personId, until: inDays(40), why: "A case" }),
    );

    await forgetOldRecords({ now: inDays(35), schoolId });

    await expect(see()).resolves.toMatchObject({ data: [{ day: DAY }] });

    await forgetOldRecords({ now: inDays(45), schoolId });

    await expect(see()).resolves.toMatchObject({ data: [] });
  });
});
