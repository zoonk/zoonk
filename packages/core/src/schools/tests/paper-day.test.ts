import { foundRow } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANA, type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { readWorkSays } from "../marks/read-work-says";
import { seeRecipients } from "../messages/find-recipients";
import { listMyWork } from "../student/list-my-work";
import { changeTestDay, giveMoreTime, giveTest } from "./give-test";
import { saveSheet } from "./save-sheet";
import { seeTest } from "./see-test";

/** Tuesday, at 10:00 at school. */
const START = new Date("2026-09-15T15:00:00.000Z");
const THURSDAY = "2026-09-17";
const FRIDAY = "2026-09-18";

const on = (day: string) => ({ day, ends: null, starts: null });

describe("the day of a test on paper", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    vi.useFakeTimers({ now: START, toFake: ["Date"] });
    school = await makeTestSchool();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const readMine = async () => {
    const { work } = await school.asStudent(ANA, () => ready(askSchool(listMyWork, {})));
    return work;
  };

  it("is what students are told, and moves when the class does", async () => {
    const assignmentId = await school.draft();
    await ready(changeSchool(giveTest, { assignmentId, when: on(THURSDAY) }));

    await expect(readMine()).resolves.toMatchObject([
      { dueOn: THURSDAY, givenOn: THURSDAY, isOpen: false },
    ]);

    // Nobody has a clock on paper, so more time for everybody never moves its day into the next.
    await ready(changeSchool(giveMoreTime, { assignmentId, enrollmentId: null, minutes: 60 }));

    await expect(readMine()).resolves.toMatchObject([{ dueOn: THURSDAY }]);

    await ready(changeSchool(changeTestDay, { assignmentId, day: FRIDAY }));

    await expect(readMine()).resolves.toMatchObject([{ dueOn: FRIDAY, givenOn: FRIDAY }]);

    await expect(
      changeSchool(changeTestDay, { assignmentId, day: "2026-09-14" }),
    ).resolves.toMatchObject({ reason: "dayPassed" });

    await ready(changeSchool(changeTestDay, { assignmentId, day: null }));

    await expect(readMine()).resolves.toMatchObject([{ dueOn: null, givenOn: null }]);
  });

  it("is the day it was given when it's for any day, however long ago somebody began it", async () => {
    const id = await school.draft();
    vi.setSystemTime(new Date(`${FRIDAY}T15:00:00Z`));
    await ready(changeSchool(giveTest, { assignmentId: id, when: null }));

    await expect(
      school.within((db) =>
        db.query.assignments.findFirst({ columns: { createdAt: true }, where: { id } }),
      ),
    ).resolves.toStrictEqual({ createdAt: new Date() });
  });

  it("goes by with the pile unread, and nobody owes it or is told they didn't hand it in", async () => {
    const assignmentId = await school.draft();
    await ready(changeSchool(giveTest, { assignmentId, when: on(THURSDAY) }));
    const sheet = await school.fill(assignmentId, ANA);
    vi.setSystemTime(new Date("2026-09-21T15:00:00.000Z"));

    const { groups } = await ready(askSchool(seeRecipients, { classId: school.classId("6A") }));

    expect(groups.filter(({ why }) => why === "notHandedIn")).toStrictEqual([]);

    const says = await school.within(async (db) => {
      const row = foundRow(await db.query.assignments.findFirst({ where: { id: assignmentId } }));

      const { says: sayOf } = await readWorkSays({
        asked: [row],
        db,
        now: new Date(),
        timeZone: "UTC",
      });

      return sayOf(school.enrollmentId(ANA), row);
    });

    expect(says).toStrictEqual({ is: "notIn", isLate: false });

    // Read days later, it counts as it always did.
    await ready(changeSchool(saveSheet, { ...sheet, at: new Date().toISOString() }));

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });
  });

  it("starts on the next day the class meets", async () => {
    const assignmentId = await school.draft();
    const { nextDay } = await ready(askSchool(seeTest, { assignmentId }));

    expect(nextDay).toBe("2026-09-16");
  });
});
