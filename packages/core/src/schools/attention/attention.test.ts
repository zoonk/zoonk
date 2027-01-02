import { type Filter, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool } from "../_test-utils/term-marks";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import {
  addToTalk,
  bringTalkBack,
  comeBackTo,
  endTalk,
  planTalk,
  sayItHelped,
  tickTalk,
} from "./change-talks";
import { listMySteps, seeComeBacks } from "./my-steps";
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
        const classId = school.classId("6A");

        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        const { id: rollId } = await db
          .insert(tables.attendanceRolls)
          .values({
            classId,
            day: parseIsoDay(addIsoDays({ day: from, days: week * WEEK })),
            expected: [school.enrollmentId(AVA), school.enrollmentId(BEN)],
            takenAt: MEETING,
          })
          .returning()
          .then(foundRow);

        if (week < away) {
          // oxlint-disable-next-line no-await-in-loop -- As above.
          await db
            .insert(tables.attendanceMarks)
            .values({
              classId,
              code: "unexcused",
              enrollmentId: school.enrollmentId(AVA),
              meaning: "unexcused",
              rollId,
            });
        }
      }
    });
  }

  async function openTalks() {
    const answer = await openSchoolRecord(seeToTalk, { schoolId: school.schoolId });

    if (answer.status !== "ready") {
      throw new Error(`Expected the list, got ${answer.status}`);
    }

    return answer.data.talks;
  }

  async function list() {
    const talks = await openTalks();

    return talks.map(({ name, nextStep, owner, reasons, state }) => ({
      name,
      nextStep,
      owner: owner?.name ?? null,
      reasons,
      state,
    }));
  }

  async function find(name: readonly [string, string], state: string) {
    const talks = await openTalks();
    const found = talks.find((one) => one.name === name.join(" ") && one.state === state);

    if (!found) {
      throw new Error(`Nobody is ${state}`);
    }

    return found;
  }

  const countRows = () => school.within((db) => db.$count(tables.concerns));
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

  beforeEach(async () => {
    vi.useFakeTimers({ now: MEETING, toFake: ["Date"] });
    await school.signIn();
  });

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

  it("reconsiders the pattern when a past Monday changes between late and excused", async () => {
    const where = {
      enrollmentId: school.enrollmentId(AVA),
      roll: { day: { eq: parseIsoDay(FIRST_MONDAY) } },
    } satisfies Filter<"attendanceMarks">;

    const correct = (meaning: "excused" | "late") =>
      school.within((db) =>
        db
          .update(tables.attendanceMarks)
          .set({ code: meaning, meaning })
          .where(matching.attendanceMarks(where)),
      );

    await correct("late");

    await expect(list()).resolves.toStrictEqual([]);

    await correct("excused");

    await expect(list()).resolves.toMatchObject([
      { name: "Ava Moss", reasons: [{ away: 6, is: "awayWeekday", of: 9, weekday: 1 }] },
    ]);
  });

  it("gives the next step only to somebody who has the student, and never says them why", async () => {
    const plan = { ...ofAva(), nextStep: "Call home on Sunday", replaces: null };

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

    const tick = { ...ofAva(), isDone: true };

    await expect(
      changeSchool(tickTalk, { ...tick, nextStep: "Meet the family" }),
    ).resolves.toStrictEqual({ reason: "stepChanged", status: "refused" });

    await expect(
      changeSchool(tickTalk, { ...tick, nextStep: "Call home on Sunday" }),
    ).resolves.toMatchObject({ status: "ready" });
  });

  it("asks in two weeks if it helped, and counts again from there", async () => {
    await expect(list()).resolves.toMatchObject([{ state: "done" }]);

    vi.setSystemTime(afterDays(13));

    await expect(list()).resolves.toStrictEqual([]);

    vi.setSystemTime(afterDays(14));

    await expect(list()).resolves.toMatchObject([{ name: "Ava Moss", state: "back" }]);

    const { lookAgainOn } = await find(AVA, "back");

    await changeSchool(sayItHelped, {
      ...ofAva(),
      helped: true,
      lookAgainOn: lookAgainOn ?? "",
      nextStep: "Call home on Sunday",
    });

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
      db
        .insert(tables.concerns)
        .values({ ...ben, closedAt: new Date(), seen: [], why: "askedForPerson" })
        .returning()
        .then(foundRow),
    );

    const ended = await changeSchool(endTalk, { ...ben, nextStep: null });

    await expect(list()).resolves.toStrictEqual([]);

    const endedIds = ended.status === "ready" ? ended.data.endedIds : [];
    await changeSchool(bringTalkBack, { ...ben, endedIds: [...endedIds, asked.id] });

    await expect(list()).resolves.toMatchObject(listed);

    const after = await school.within((db) =>
      db.query.concerns.findFirst({ where: { id: asked.id } }).then(foundRow),
    );

    expect(after.closedAt).toStrictEqual(asked.closedAt);
  });

  it("shows a new worry beside the step that waits, and hears each answer about its own step", async () => {
    const ben = { personId: school.personId(BEN) };
    const start = Date.now();
    const pass = (days: number) => vi.setSystemTime(start + days * 86_400_000);
    const step = { ownerId: school.personId(GRACE), ...ben };

    await changeSchool(planTalk, { ...step, nextStep: "Call home", replaces: null });
    await changeSchool(tickTalk, { ...ben, isDone: true, nextStep: "Call home" });

    pass(8);

    await expect(list()).resolves.toStrictEqual([]);

    await changeSchool(addToTalk, { ...ben, words: "Fell asleep in class" });

    const fresh = { reasons: [{ words: "Fell asleep in class" }], state: "new" };

    await expect(list()).resolves.toMatchObject([fresh]);

    pass(14);

    const back = { nextStep: "Call home", reasons: [{ is: "said" }], state: "back" };

    await expect(list()).resolves.toMatchObject([back, fresh]);

    // Two people have the question open. One says no, and the team agrees on another step.
    const { lookAgainOn } = await find(BEN, "back");
    const say = { ...ben, lookAgainOn: lookAgainOn ?? "", nextStep: "Call home" };
    await changeSchool(sayItHelped, { ...say, helped: false });

    await expect(list()).resolves.toMatchObject([
      { nextStep: null, reasons: [{ is: "said" }, { is: "said" }], state: "new" },
    ]);

    // What didn't help is still known when it's taken off by mistake and put back.
    const ended = await changeSchool(endTalk, { ...ben, nextStep: null });
    const endedIds = ended.status === "ready" ? ended.data.endedIds : [];

    await expect(changeSchool(bringTalkBack, { ...ben, endedIds })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(list()).resolves.toMatchObject([{ reasons: [{}, {}], state: "new" }]);

    await changeSchool(planTalk, { ...step, nextStep: "See the tutor", replaces: null });

    await expect(changeSchool(sayItHelped, { ...say, helped: true })).resolves.toStrictEqual({
      reason: "stepChanged",
      status: "refused",
    });

    await expect(list()).resolves.toMatchObject([{ nextStep: "See the tutor", state: "planned" }]);
  });

  it("brings back what somebody promised a student on its day, to them alone, and not before", async () => {
    const promise = { nextStep: "Find her at lunch", ...ofAva() };
    const readMine = () => askSchool(listMySteps, { schoolId: school.schoolId });

    const hers = [
      { className: "6A", name: "Ava Moss", personId: ofAva().personId, step: promise.nextStep },
    ];

    await expect(
      changeSchool(comeBackTo, { ...promise, day: "2026-11-12" }),
    ).resolves.toMatchObject({ reason: "pastDay", status: "refused" });

    await changeSchool(comeBackTo, { ...promise, day: "2026-11-16" });

    await expect(readMine()).resolves.toMatchObject({ data: { steps: [] } });

    await expect(askSchool(seeComeBacks, ofAva())).resolves.toMatchObject({
      data: { canChange: true, steps: [{ day: "2026-11-16", step: promise.nextStep }] },
    });

    // Her teacher has her too, and it was promised by somebody else.
    await signInToSchool(grace);

    expect(JSON.stringify(await readMine())).not.toContain(promise.nextStep);
    await expect(askSchool(seeComeBacks, ofAva())).resolves.toMatchObject({ data: { steps: [] } });

    // A weekend later, and still there the day after nobody ticked it.
    vi.setSystemTime(afterDays(4));
    await school.signIn();

    await expect(readMine()).resolves.toMatchObject({ data: { steps: hers } });

    await changeSchool(tickTalk, { ...promise, isDone: true });

    await expect(readMine()).resolves.toMatchObject({ data: { steps: [] } });
    await expect(find(AVA, "done")).resolves.toMatchObject({ nextStep: promise.nextStep });
  });
});
