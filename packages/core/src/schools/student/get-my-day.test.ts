import { forbidAi } from "@zoonk/testing/forbid-ai";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { getSchoolDay } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { giveWork } from "../work/give-work";
import { handIn } from "../work/hand-in";
import { getMyDay } from "./get-my-day";

const DAYS_AGO = 2;
const NOON_MS = MS_PER_DAY * 0.75;

let world: SchoolWorld;

async function giveSomething(title: string): Promise<string> {
  const given = await world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId: world.home.classSubjectId,
      dueOn: null,
      enrollmentIds: [],
      work: { accepts: ["text"], kind: "file", prompt: "", title },
    }),
  );

  if (given.status !== "ready") {
    throw new Error(`Expected the work to be given, not ${given.status}`);
  }

  return given.data.assignmentId;
}

async function readMyDay() {
  const answer = await world.as("student", getMyDay);

  if (answer.status !== "ready") {
    throw new Error(`Expected a day, not ${answer.status}`);
  }

  return answer.data;
}

describe("a student who was away", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(forbidAi);

  it("catches up on what was given those days, and it leaves the list as it's done", async () => {
    const { classId, enrollmentId, schoolId } = world.home;
    const [missedId, todayId] = [await giveSomething("Two plants"), await giveSomething("A map")];
    const today = getSchoolDay({ now: new Date(), timeZone: "America/Chicago" });
    const day = new Date(today.getTime() - DAYS_AGO * MS_PER_DAY);

    await workInSchool(schoolId, async ({ db }) => {
      await db.assignment.update({
        data: { createdAt: new Date(day.getTime() + NOON_MS) },
        where: { id: missedId },
      });

      await db.attendanceRoll.createMany({
        data: { classId, day, expected: [enrollmentId], takenAt: new Date() },
        skipDuplicates: true,
      });

      const roll = await db.attendanceRoll.findFirstOrThrow({ where: { classId, day } });

      await db.attendanceMark.createMany({
        data: { classId, code: "away", enrollmentId, meaning: "excused", rollId: roll.id },
        skipDuplicates: true,
      });
    });

    const before = await readMyDay();

    expect(before.catchUp).toMatchObject([
      { day: toIsoDay(day), items: [{ title: "Two plants" }] },
    ]);

    // What they missed is in one place, never on Today as something owed too.
    const elsewhere = [before.top, ...before.due].map((item) => item?.key);

    expect(elsewhere).toContain(todayId);
    expect(elsewhere).not.toContain(missedId);

    await world.as("student", () =>
      changeSchool(handIn, { assignmentId: missedId, text: "One went pale." }),
    );

    await expect(readMyDay()).resolves.toMatchObject({ catchUp: null });
  });
});
