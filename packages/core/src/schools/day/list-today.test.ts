import { randomUUID } from "node:crypto";
import { eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signInToSchool } from "../_test-utils/sign-in";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { seededClassId, seededSubjectId } from "../seed/seeded-ids";
import { type SeededAdult, type SeededSchool, writeSchool } from "../seed/write-school";
import { type Today, listToday } from "./list-today";

const MONDAY = 1;

/** Tuesday, September 8 in every school here. */
const NOON_UTC = new Date("2026-09-08T12:00:00Z");
const TUESDAY = 2;

async function addSchool({
  staff,
  timeZone,
  times,
}: Pick<SeededSchool, "staff" | "timeZone"> & {
  times: Record<string, { ends: string; starts: string }>;
}) {
  const key = randomUUID();

  const id = await writeSchool({
    classes: Object.keys(times).map((name) => ({
      grade: "6",
      name,
      students: [[`${name} student`, "Alves"]],
      subjects: ["math"],
    })),
    confirmed: true,
    key,
    name: `School in ${timeZone}`,
    place: "US-TX",
    staff,
    timeZone,
    year: 2026,
  });

  await workInSchool(id, async ({ db }) => {
    for (const [name, time] of Object.entries(times)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.classSubjects)
        .set({
          meets: [
            { day: TUESDAY, ...time },
            { day: MONDAY, ...time },
          ],
        })
        .where(eq(tables.classSubjects.id, seededSubjectId(key, { name, subject: "math" })));
    }
  });

  return { id, key };
}

async function readToday(): Promise<Today> {
  const answer = await runSchoolCapability({ capability: listToday, sent: {} });

  if (answer.status !== "ready") {
    throw new Error(`Expected a day, got ${answer.status}`);
  }

  return answer.data as Today;
}

describe("a teacher's day", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("puts two schools an hour apart in the order they really happen", async () => {
    vi.useFakeTimers({ now: NOON_UTC, toFake: ["Date"] });
    const marina = await userFixture();

    const teaches = (inClass: string): SeededAdult => ({
      email: marina.email,
      name: ["Marina", "Duarte"],
      place: { inClass, subject: "math" },
      role: "teacher",
    });

    await addSchool({
      staff: [teaches("East early"), teaches("East late")],
      timeZone: "America/Sao_Paulo",
      times: {
        "East early": { ends: "09:50", starts: "09:00" },
        "East late": { ends: "11:50", starts: "11:00" },
        "Someone else's": { ends: "09:50", starts: "09:00" },
      },
    });

    await addSchool({
      staff: [teaches("West")],
      timeZone: "America/Manaus",
      // An hour behind, so it starts at 10:30 by the other school's clock.
      times: { West: { ends: "10:20", starts: "09:30" } },
    });

    await signInToSchool(marina);
    const { meetings, next } = await readToday();

    expect(meetings.map(({ className, startsAt }) => [className, startsAt])).toStrictEqual([
      ["East early", "2026-09-08T12:00:00.000Z"],
      ["West", "2026-09-08T13:30:00.000Z"],
      ["East late", "2026-09-08T14:00:00.000Z"],
    ]);

    expect(next).toMatchObject({ className: "East early", day: "2026-09-14" });
  });

  it("says when each class meets next, the ones nobody gave an hour last", async () => {
    // 10:00 in Chicago on Tuesday: 6A is over and 6B is still to come.
    vi.useFakeTimers({ now: new Date("2026-09-08T15:00:00Z"), toFake: ["Date"] });
    const ada = await userFixture();

    const teaches = (inClass: string): SeededAdult => ({
      email: ada.email,
      name: ["Ada", "Moss"],
      place: { inClass, subject: "math" },
      role: "teacher",
    });

    const { id, key } = await addSchool({
      staff: ["5C", "6A", "6B"].map((name) => teaches(name)),
      timeZone: "America/Chicago",
      times: {
        "5C": { ends: "08:50", starts: "08:00" },
        "6A": { ends: "09:50", starts: "09:00" },
        "6B": { ends: "11:50", starts: "11:00" },
      },
    });

    await workInSchool(id, ({ db }) =>
      db
        .update(tables.classSubjects)
        .set({ meets: [] })
        .where(eq(tables.classSubjects.id, seededSubjectId(key, { name: "5C", subject: "math" }))),
    );

    await signInToSchool(ada);
    const { classes } = await readToday();

    expect(classes).toMatchObject([
      { className: "6B", next: { day: "2026-09-08", starts: "11:00" } },
      { className: "6A", next: { day: "2026-09-14", starts: "09:00" } },
      { className: "5C", next: null, subjects: [{ next: null, subjectKey: "math" }] },
    ]);
  });

  it("shows the year's first class all through the holidays before it", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-20T15:00:00Z"), toFake: ["Date"] });
    const ada = await userFixture();

    await addSchool({
      staff: [
        {
          email: ada.email,
          name: ["Ada", "Moss"],
          place: { inClass: "6A", subject: "math" },
          role: "teacher",
        },
      ],
      timeZone: "America/Chicago",
      times: { "6A": { ends: "09:50", starts: "09:00" } },
    });

    await signInToSchool(ada);

    await expect(readToday()).resolves.toMatchObject({
      meetings: [],
      next: { className: "6A", day: "2026-08-24" },
    });
  });

  it("reminds a teacher of the last roll they owe and of where the class stopped", async () => {
    vi.useFakeTimers({ now: new Date("2026-09-15T12:00:00Z"), toFake: ["Date"] });
    const ada = await userFixture();

    const teaches = (inClass: string): SeededAdult => ({
      email: ada.email,
      name: ["Ada", "Moss"],
      place: { inClass, subject: "math" },
      role: "teacher",
    });

    const time = { ends: "09:50", starts: "09:00" };

    const { id, key } = await addSchool({
      staff: [teaches("6A"), teaches("6B")],
      timeZone: "America/Chicago",
      times: { "6A": time, "6B": time },
    });

    // Only 6A ever took attendance here: last Tuesday, and not this Monday.
    await workInSchool(id, async ({ db }) => {
      await db
        .insert(tables.attendanceRolls)
        .values({
          classId: seededClassId(key, "6A"),
          day: new Date("2026-09-08"),
          expected: [],
          slot: 1,
          takenAt: new Date("2026-09-08T14:10:00Z"),
        });

      await db
        .insert(tables.classSessions)
        .values({
          classSubjectId: seededSubjectId(key, { name: "6A", subject: "math" }),
          day: new Date("2026-09-14"),
          note: "We stopped on page 48.",
          state: "taught",
        });
    });

    await signInToSchool(ada);
    const { meetings, untaken } = await readToday();

    expect(untaken).toMatchObject([{ className: "6A", day: "2026-09-14", slot: 1 }]);

    expect(meetings.map(({ className, note }) => [className, note])).toStrictEqual([
      ["6A", "We stopped on page 48."],
      ["6B", null],
    ]);
  });

  it("gives a substitute the classes of whoever they stand in for", async () => {
    vi.useFakeTimers({ now: NOON_UTC, toFake: ["Date"] });
    const sam = await userFixture();

    await addSchool({
      staff: [
        { name: ["Grace", "Lind"], place: { inClass: "6A", subject: "math" }, role: "teacher" },
        { email: sam.email, name: ["Sam", "Weiss"], place: { inClass: "6A" }, role: "substitute" },
      ],
      timeZone: "America/Chicago",
      times: { "6A": { ends: "09:50", starts: "09:00" } },
    });

    await signInToSchool(sam);
    const { meetings } = await readToday();

    expect(meetings).toMatchObject([{ className: "6A", roll: { slot: 1, taken: null } }]);
  });
});
