import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { toDate } from "../day/day-date";
import { addToTalk, endTalk, planTalk, sayItHelped, tickTalk } from "./change-talks";
import { listMySteps } from "./my-steps";
import { seeToTalk } from "./see-to-talk";

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const NOAH = ["Noah", "Reyes"] as const;
const GRACE = ["Grace", "Lin"] as const;
const THEO = ["Theo", "Park"] as const;

const FIRST_MONDAY = "2026-09-14";
const WEEK = 7;
/** Friday of the ninth week, at noon in Portland. */
const MEETING = new Date("2026-11-13T20:00:00Z");
const afterDays = (days: number) => new Date(MEETING.getTime() + days * 86_400_000);

describe("the students a team talks about in its weekly meeting", () => {
  let school: OneSchool;
  let grace: Awaited<ReturnType<typeof userFixture>>;

  /** Mondays with attendance taken, and Ava away on the first ones. */
  function takeMondays({ away, from, weeks }: { away: number; from: string; weeks: number }) {
    return school.within(async (db) => {
      for (let week = 0; week < weeks; week += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await db.attendanceRoll.create({
          data: {
            classId: school.classId("6A"),
            day: toDate(addIsoDays({ day: from, days: week * WEEK })),
            expected: [school.enrollmentId(AVA), school.enrollmentId(BEN)],
            marks:
              week < away
                ? {
                    create: {
                      code: "unexcused",
                      enrollmentId: school.enrollmentId(AVA),
                      meaning: "unexcused",
                    },
                  }
                : undefined,
            takenAt: MEETING,
          },
        });
      }
    });
  }

  async function list() {
    const answer = await openSchoolRecord(seeToTalk, { schoolId: school.schoolId });

    if (answer.status !== "ready") {
      throw new Error(`Expected the list, got ${answer.status}`);
    }

    return answer.data.talks.map(({ name, nextStep, owner, reasons, state }) => ({
      name,
      nextStep,
      owner: owner?.name ?? null,
      reasons,
      state,
    }));
  }

  const countRows = () => school.within((db) => db.concern.count());
  const ofAva = () => ({ personId: school.personId(AVA) });

  beforeAll(async () => {
    vi.useFakeTimers({ now: MEETING, toFake: ["Date"] });
    grace = await userFixture({ name: "Grace Lin" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN], subjects: ["math"] },
        { grade: "7", name: "7B", students: [NOAH], subjects: ["math"] },
      ],
      place: "US-OR",
      staff: [
        { email: grace.email, name: GRACE, place: { inClass: "6A" }, role: "teacher" },
        { name: THEO, place: { inClass: "7B" }, role: "teacher" },
      ],
      timeZone: "America/Los_Angeles",
    });

    await takeMondays({ away: 6, from: FIRST_MONDAY, weeks: 9 });
  });

  beforeEach(() => school.signIn());

  afterAll(() => vi.useRealTimers());

  it("lists who the rules see, and puts nobody on record before somebody does something", async () => {
    await expect(list()).resolves.toStrictEqual([
      {
        name: "Ava Moss",
        nextStep: null,
        owner: null,
        reasons: [{ away: 6, is: "awayWeekday", of: 9, weekday: 1 }],
        state: "new",
      },
    ]);

    await expect(countRows()).resolves.toBe(0);
  });

  it("gives the next step only to somebody who has the student, and never says them why", async () => {
    const plan = { ...ofAva(), nextStep: "Call home on Sunday" };

    await expect(
      changeSchool(planTalk, { ...plan, ownerId: school.personId(THEO) }),
    ).resolves.toStrictEqual({ reason: "notTheirStudent", status: "refused" });

    await expect(
      changeSchool(planTalk, { ...plan, ownerId: school.personId(GRACE) }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(list()).resolves.toMatchObject([{ owner: "Grace Lin", state: "planned" }]);

    await signInToSchool(grace);
    const steps = await askSchool(listMySteps, { schoolId: school.schoolId });

    expect(steps).toStrictEqual({
      data: {
        steps: [
          {
            className: "6A",
            name: "Ava Moss",
            personId: school.personId(AVA),
            step: "Call home on Sunday",
          },
        ],
      },
      status: "ready",
    });

    await expect(openSchoolRecord(seeToTalk, { schoolId: school.schoolId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    await expect(changeSchool(tickTalk, { ...ofAva(), isDone: true })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("asks in two weeks if it helped, and counts again from there", async () => {
    await expect(list()).resolves.toMatchObject([{ state: "done" }]);

    vi.setSystemTime(afterDays(13));

    await expect(list()).resolves.toStrictEqual([]);

    vi.setSystemTime(afterDays(14));

    await expect(list()).resolves.toMatchObject([{ name: "Ava Moss", state: "back" }]);

    await changeSchool(sayItHelped, { ...ofAva(), helped: true });

    await expect(list()).resolves.toStrictEqual([]);

    // The six Mondays that were talked about don't come back, and five new ones aren't six.
    await takeMondays({ away: 5, from: "2026-11-30", weeks: 5 });
    vi.setSystemTime(new Date("2027-01-01T20:00:00Z"));

    await expect(list()).resolves.toStrictEqual([]);
  });

  it("holds a student somebody added, takes them off, and puts them back", async () => {
    const ben = { personId: school.personId(BEN) };
    await changeSchool(addToTalk, { ...ben, words: "Eats alone since the holidays" });

    const listed = [
      {
        name: "Ben Ito",
        reasons: [{ by: "Paula Nadar", is: "said", words: "Eats alone since the holidays" }],
        state: "new",
      },
    ];

    await expect(list()).resolves.toMatchObject(listed);

    // Somebody just talked with Ben, who had asked for a person. That isn't this list's to open again.
    const asked = await school.within((db) =>
      db.concern.create({
        data: { ...ben, closedAt: new Date(), seen: [], why: "askedForPerson" },
      }),
    );

    await changeSchool(endTalk, { ...ben, isOver: true });

    await expect(list()).resolves.toStrictEqual([]);

    await changeSchool(endTalk, { ...ben, isOver: false });

    await expect(list()).resolves.toMatchObject(listed);

    const after = await school.within((db) =>
      db.concern.findUniqueOrThrow({ where: { id: asked.id } }),
    );

    expect(after.closedAt).toStrictEqual(asked.closedAt);
  });
});
