import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { startCase } from "../absences/hold-absence";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { getKeptDay } from "../day/get-kept-day";
import { type Roll, seeRoll } from "./see-roll";
import { type TakeAttendance, takeAttendance } from "./take-attendance";

const TODAY = "2026-09-08";
const TOMORROW = "2026-09-09";
const YESTERDAY = "2026-09-04";
const MORNING = new Date("2026-09-08T13:45:00Z");

describe("taking attendance", () => {
  let world: SchoolWorld;
  let ben: string;

  function atHome<T>(run: (db: SchoolsDb) => Promise<T>) {
    return workInSchool(world.home.schoolId, ({ db }) => run(db));
  }

  async function see(day = TODAY): Promise<Roll> {
    const answer = await world.as("homeroom", () =>
      askSchool(seeRoll, { classId: world.home.classId, day }),
    );

    if (answer.status !== "ready") {
      throw new Error(`Expected the roll, got ${answer.status}`);
    }

    return answer.data;
  }

  function toSent(
    roll: Roll,
    marks: Record<string, string>,
    by: "homeroom" | "mathTeacher" | "office" = "homeroom",
  ): TakeAttendance {
    return {
      by: world.staffId(by),
      classId: world.home.classId,
      classSubjectId: null,
      day: roll.day,
      marks: Object.entries(marks).map(([enrollmentId, code]) => ({ code, enrollmentId })),
      seen: {
        marks: roll.students.flatMap(({ code, enrollmentId }) =>
          code && roll.revision > 0 ? [{ code, enrollmentId }] : [],
        ),
        revision: roll.revision,
        students: roll.students.map(({ enrollmentId }) => enrollmentId),
      },
      slot: 1,
      takenAt: new Date().toISOString(),
    };
  }

  function take(
    roll: Roll,
    marks: Record<string, string>,
    { by = "homeroom", key }: { by?: "homeroom" | "office"; key?: string } = {},
  ) {
    return world.as(by, () => changeSchool(takeAttendance, toSent(roll, marks, by), { key }));
  }

  const listCodes = async (day = TODAY) => {
    const { students } = await see(day);
    return Object.fromEntries(students.map(({ code, name }) => [name.short, code]));
  };

  const listStories = () =>
    atHome(async (db) => ({
      absences: await db.query.absences.findMany(),
      dues: await db.query.schoolDues.findMany(),
    }));

  beforeAll(async () => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
    world = await makeSchoolWorld();
    const { students } = await see();
    ben = students.find(({ name }) => name.short === "Ben")?.enrollmentId ?? "";
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
  });

  afterEach(() =>
    atHome(async (db) => {
      await db.delete(tables.absences);
      await db.delete(tables.schoolDues);
      await db.delete(tables.attendanceRolls);
    }),
  );

  it("saves once what a phone sends twice at the same moment, and owes one message", async () => {
    const roll = await see();
    const key = randomUUID();

    const answers = await Promise.all([
      take(roll, { [ben]: "unexcused" }, { key }),
      take(roll, { [ben]: "unexcused" }, { key }),
      take(roll, { [ben]: "unexcused" }),
    ]);

    expect(answers).toMatchObject(
      answers.map(() => ({
        data: { here: 1, marks: [{ code: "unexcused", enrollmentId: ben }], of: 2, revision: 1 },
        status: "ready",
      })),
    );

    await expect(listStories()).resolves.toMatchObject({
      absences: [{ state: "asked" }],
      dues: [{ kind: "tellAbsence" }],
    });
  });

  it("keeps both people's changes, and asks when they disagree about one student", async () => {
    const [phone, office] = [await see(), await see()];
    const ava = world.home.enrollmentId;

    await take(phone, { [ben]: "unexcused" });

    await expect(take(office, {}, { by: "office" })).resolves.toMatchObject({
      now: { revision: 1, students: [{ code: "unexcused" }, { code: null }], takenBy: "Hana Katz" },
      reason: "changed",
      status: "refused",
    });

    const [later, atSameTime] = [await see(), await see()];
    await take(later, { [ben]: "tardy" });
    await take(atSameTime, { [ava]: "excused", [ben]: "unexcused" }, { by: "office" });

    await expect(listCodes()).resolves.toStrictEqual({ Ava: "excused", Ben: "tardy" });

    // The teacher took it first, and hears who said the other thing since.
    await expect(take(later, { [ava]: "tardy", [ben]: "tardy" })).resolves.toMatchObject({
      now: { takenBy: "Olga Rossi" },
      reason: "changed",
    });
  });

  it("tells nobody about a wrong tap put right in time, and closes one already told", async () => {
    await take(await see(), { [ben]: "unexcused" });
    await take(await see(), {});

    await expect(listStories()).resolves.toStrictEqual({ absences: [], dues: [] });

    await take(await see(), { [ben]: "unexcused" });

    await atHome(async (db) => {
      const { id } = foundRow(await db.query.absences.findFirst());

      await db
        .insert(tables.schoolMessages)
        .values({ absenceId: id, language: "en", words: "Is Ben coming today?" });

      await db.delete(tables.schoolDues);
    });

    await take(await see(), { [ben]: "tardy" });

    await expect(listStories()).resolves.toMatchObject({
      absences: [{ state: "closed" }],
      dues: [],
    });
  });

  it("counts nobody the teacher's screen didn't show, and asks about them by name", async () => {
    const roll = await see();

    const lee = await atHome(async (db) => {
      const person = await db
        .insert(tables.schoolPeople)
        .values({ givenName: "Lee", searchName: "lee" })
        .returning()
        .then(foundRow);

      return db
        .insert(tables.enrollments)
        .values({
          classId: world.home.classId,
          gradeKey: "6",
          personId: person.id,
          startsOn: parseIsoDay(TODAY),
        })
        .returning()
        .then(foundRow);
    });

    const enrollmentId = lee?.id ?? "";

    await expect(take(roll, {})).resolves.toMatchObject({
      data: { here: 2, of: 2, unseen: [{ enrollmentId, name: "Lee" }] },
    });

    await expect(take(await see(), { [enrollmentId]: "unexcused" })).resolves.toMatchObject({
      data: { here: 2, of: 3, unseen: [] },
    });

    await atHome((db) =>
      db
        .delete(tables.schoolPeople)
        .where(eq(tables.schoolPeople.id, lee?.personId ?? ""))
        .returning()
        .then(foundRow),
    );
  });

  it("asks about a child whose family said they're ill, when a phone's old screen says they're here", async () => {
    const old = await see();

    await atHome((db) =>
      db
        .insert(tables.absences)
        .values({
          day: parseIsoDay(TODAY),
          personId: world.home.personId,
          ...startCase([{ at: new Date(), choice: "sick", personId: null, step: "announced" }]),
        })
        .returning()
        .then(foundRow),
    );

    await expect(take(old, {})).resolves.toMatchObject({
      data: { here: 1, of: 1, unseen: [{ enrollmentId: world.home.enrollmentId, name: "Ava" }] },
    });

    await expect(listStories()).resolves.toMatchObject({ absences: [{ state: "announced" }] });
  });

  it("keeps the reason somebody gave, when an old screen only says the child is away", async () => {
    const [old, ava] = [await see(), world.home.enrollmentId];

    await atHome((db) =>
      db
        .insert(tables.absences)
        .values({
          day: parseIsoDay(TODAY),
          personId: world.home.personId,
          ...startCase([{ at: new Date(), choice: "sick", personId: null, step: "announced" }]),
        })
        .returning()
        .then(foundRow),
    );

    await expect(take(old, { [ava]: "unexcused" })).resolves.toMatchObject({
      data: { marks: [{ code: "excused", enrollmentId: ava }], unseen: [] },
    });

    const before = await see();
    await take(before, { [ava]: "excused", [ben]: "excused" }, { by: "office" });

    // They agree that Ben isn't there, so nobody is asked.
    await expect(take(before, { [ava]: "excused", [ben]: "unexcused" })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(listCodes()).resolves.toStrictEqual({ Ava: "excused", Ben: "excused" });

    // Somebody who saw the reason and says otherwise means it.
    await take(await see(), { [ava]: "excused", [ben]: "unexcused" });

    await expect(listCodes()).resolves.toStrictEqual({ Ava: "excused", Ben: "unexcused" });
  });

  it("knows a phone's own save by its receipt, and never by its marks", async () => {
    const roll = await see();
    const [first, second] = [randomUUID(), randomUUID()];

    const retake = (code: string, earlier: string[]) =>
      world.as("homeroom", () =>
        changeSchool(
          takeAttendance,
          { ...toSent(roll, { [ben]: code }), earlier },
          { key: second },
        ),
      );

    // A colleague's very same mark got there, and this phone's own didn't.
    await take(roll, { [ben]: "unexcused" }, { by: "office" });

    await expect(retake("tardy", [first])).resolves.toMatchObject({ reason: "changed" });

    await atHome((db) => db.delete(tables.attendanceRolls));
    await take(roll, { [ben]: "unexcused" }, { key: first });

    await expect(retake("tardy", [first])).resolves.toMatchObject({ data: { revision: 2 } });
  });

  it("says whose phone it is on a day with no classes, so what waits there is sent", async () => {
    vi.setSystemTime(new Date("2026-09-12T15:00:00Z"));
    const kept = await world.as("homeroom", () => getKeptDay());
    vi.setSystemTime(MORNING);

    expect(kept).toMatchObject({ personIds: [world.staffId("homeroom")], rolls: [] });
  });

  it("keeps tomorrow's classes on a phone too, ready to take on their own day", async () => {
    const kept = await world.as("homeroom", () => getKeptDay());

    expect(kept?.today.meetings.map(({ day }) => day)).toStrictEqual([TODAY, TOMORROW]);

    expect(kept?.rolls).toMatchObject([
      { day: TODAY, isOpen: true, students: [{}, {}], today: TODAY },
      { day: TOMORROW, isOpen: true, students: [{}, {}], today: TOMORROW },
    ]);
  });

  it("never lets a subject's teacher change another class by naming both", async () => {
    const sent = toSent(await see(), {}, "mathTeacher");

    const answer = await world.as("mathTeacher", () =>
      changeSchool(takeAttendance, {
        ...sent,
        classId: world.homeElsewhere.classId,
        classSubjectId: world.home.classSubjectId,
      }),
    );

    expect(answer).toStrictEqual({ reason: "notInClass", status: "refused" });

    await expect(atHome((db) => db.$count(tables.attendanceRolls))).resolves.toBe(0);
  });

  it("never saves one teacher's taps as another's, on a phone that changed hands", async () => {
    const sent = toSent(await see(), { [ben]: "unexcused" });

    await expect(
      world.as("office", () => changeSchool(takeAttendance, sent)),
    ).resolves.toStrictEqual({ reason: "otherPerson", status: "refused" });
  });

  it("marks who the family already told us about, and asks them nothing", async () => {
    await atHome((db) =>
      db
        .insert(tables.absences)
        .values({
          day: parseIsoDay(TODAY),
          personId: world.home.personId,
          ...startCase([
            { at: new Date(), choice: "sick", personId: null, step: "announced", words: null },
          ]),
        })
        .returning()
        .then(foundRow),
    );

    await expect(listCodes()).resolves.toStrictEqual({ Ava: "excused", Ben: null });

    await take(await see(), { [world.home.enrollmentId]: "unexcused" });

    await expect(listStories()).resolves.toMatchObject({
      absences: [{ state: "announced" }],
      dues: [],
    });
  });

  it("expects who was in the class that day, and keeps it when the class changes later", async () => {
    await take(await see(YESTERDAY), {});

    await atHome(async (db) => {
      await db
        .update(tables.enrollments)
        .set({ endsOn: parseIsoDay(YESTERDAY) })
        .where(eq(tables.enrollments.id, world.home.enrollmentId));

      await db
        .update(tables.enrollments)
        .set({ startsOn: parseIsoDay(TODAY) })
        .where(eq(tables.enrollments.id, ben));
    });

    await expect(listCodes()).resolves.toStrictEqual({ Ben: null });
    await expect(listCodes(YESTERDAY)).resolves.toStrictEqual({ Ava: null, Ben: null });
    await expect(listCodes("2026-09-03")).resolves.toStrictEqual({ Ava: null });

    // A phone that still had the old list says she's away on a day she had already left.
    await take(await see(), { [world.home.enrollmentId]: "unexcused" });

    await expect(listCodes()).resolves.toStrictEqual({ Ben: null });
  });
});
