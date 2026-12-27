import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { DURING, LAST_DAY, ROUND_DAY, type TownSchool, makeTown } from "../_test-utils/town";
import { withinSchool } from "../_test-utils/within-school";
import { type SeededName, seededPersonId } from "../seed/seeded-ids";
import { getTownSchool, getTownSchools } from "./get-town";
import { openTownSchool } from "./town-tasks";

const named = (start: number, size: number): SeededName[] =>
  Array.from({ length: size }, (_, index) => [`Child${start + index}`, "Of Class"]);

const BIG = named(0, 9);
const MIDDLE = named(20, 6);
const SMALL = named(40, 3);

const CLASSES = [
  { grade: "6", name: "6A", students: BIG, subjects: ["math"] },
  { grade: "6", name: "6B", students: MIDDLE, subjects: ["math"] },
  { grade: "7", name: "7A", students: SMALL, subjects: ["math"] },
] as const;

/** An ordinary morning of a town's schools: one that said who came, one that didn't, and one that never began. */
describe("a town's schools", () => {
  let town: Awaited<ReturnType<typeof makeTown>>;
  let taken: TownSchool;
  let silent: TownSchool;
  let empty: TownSchool;

  const takeRoll = (
    school: TownSchool,
    {
      away = [],
      className,
      day = ROUND_DAY,
      students,
    }: {
      away?: readonly SeededName[];
      className: string;
      day?: string;
      students: readonly SeededName[];
    },
  ) =>
    school.within(async (client) => {
      const classId = school.classId(className);
      const rollId = randomUUID();

      await client
        .insert(tables.attendanceRolls)
        .values({
          classId,
          day: parseIsoDay(day),
          expected: students.map((name) => school.enrollmentId(name)),
          id: rollId,
          takenAt: DURING,
        });

      if (away.length > 0) {
        await client
          .insert(tables.attendanceMarks)
          .values(
            away.map((name) => ({
              classId,
              code: "unexcused",
              enrollmentId: school.enrollmentId(name),
              meaning: "unexcused" as const,
              rollId,
            })),
          );
      }
    });

  beforeAll(async () => {
    vi.useFakeTimers({ now: DURING, toFake: ["Date"] });
    town = await makeTown();

    [taken, silent, empty] = await Promise.all([
      town.addSchool("Riverside", CLASSES),
      town.addSchool("Hilltop", [{ ...CLASSES[0], students: named(60, 7) }]),
      town.addSchool("Lakeside", [{ ...CLASSES[0], students: [] }]),
    ]);

    await db.delete(tables.schoolLogins).where(eq(tables.schoolLogins.schoolId, empty.schoolId));
    // Yesterday's says nothing of today.
    await takeRoll(silent, { className: "6A", day: "2026-09-14", students: named(60, 7) });
    await takeRoll(taken, { away: BIG.slice(0, 2), className: "6A", students: BIG });
    await takeRoll(taken, { className: "6B", students: MIDDLE });
    await takeRoll(taken, { away: SMALL.slice(0, 1), className: "7A", students: SMALL });
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: DURING, toFake: ["Date"] });
  });

  it("says who came, who's late with attendance and who never began, by name", async () => {
    await town.signIn();
    const { schools } = await ready(getTownSchools(town.townId));

    expect(schools).toMatchObject([
      // An hour after nine, when a class with no timetable is taken to begin.
      {
        here: null,
        lateAt: "2026-09-15T15:00:00.000Z",
        name: "Hilltop",
        start: "ready",
        students: 7,
      },
      { here: null, lateAt: null, name: "Lakeside", start: "nobodyIn", students: null },
      { here: { here: 15, of: 18 }, lateAt: null, name: "Riverside", start: "ready", students: 18 },
    ]);
  });

  it("never gives a small class away, nor any student's name", async () => {
    await town.signIn();
    const { school } = await ready(getTownSchool(taken.schoolId));

    expect(school.here).toStrictEqual({ here: 15, of: 18 });

    // With 6B shown, whoever takes both from the school's number has 7A's three.
    expect(school.classes).toMatchObject([
      { here: { here: 7, of: 9 }, name: "6A", students: 9 },
      { here: null, name: "6B", students: 6 },
      { here: null, name: "7A", students: null },
    ]);

    expect(school.leaders).toMatchObject([{ isIn: true, name: "Paula Nadar" }]);
    expect(JSON.stringify(school)).not.toMatch(/Child\d/u);
  });

  it("asks a school for a town's test once half of its days went by", async () => {
    await town.signIn();
    await town.giveRoundTo(town.townId);
    await town.follow();

    const listToGive = async () => {
      const { schools } = await ready(getTownSchools(town.townId));
      return schools.flatMap(({ name, testToGive }) => (testToGive ? [name] : []));
    };

    await expect(listToGive()).resolves.toStrictEqual([]);
    vi.setSystemTime(new Date(`${LAST_DAY}T15:00:00Z`));
    await town.signIn();
    await expect(listToGive()).resolves.toStrictEqual(["Hilltop", "Riverside"]);

    const answer = await openTownSchool.run({ schoolId: taken.schoolId }, { files: [] });
    expect(answer).toMatchObject({ data: { tests: [{ done: 0, of: 2 }] }, status: "ready" });
  });

  it("is nobody's but the town's office", async () => {
    const isClosed = async () => {
      const [schools, school] = await Promise.all([
        getTownSchools(town.townId),
        getTownSchool(taken.schoolId),
      ]);

      expect(schools.status).toBe("notFound");
      expect(school.status).toBe("notFound");
    };

    await taken.asPrincipal();
    await isClosed();

    const other = await makeTown();
    await other.signIn();
    await isClosed();
  });

  it("shows whoever works at the town and not at its office none of its schools", async () => {
    const helper = await userFixture({ name: "Fay Ortiz" });
    const personId = seededPersonId(town.townId, ["Fay", "Ortiz"]);

    await withinSchool(town.townId, async (client) => {
      await client
        .insert(tables.schoolPeople)
        .values({ familyName: "Ortiz", givenName: "Fay", id: personId, searchName: "fay ortiz" });

      await client
        .insert(tables.schoolRoles)
        .values({ personId, reach: "school", role: "principal", startsAt: new Date("2026-01-01") });
    });

    await db
      .insert(tables.schoolLogins)
      .values({ personId, schoolId: town.townId, userId: helper.id });

    await signInToSchool(helper);

    await expect(ready(getTownSchools(town.townId))).resolves.toMatchObject({ schools: [] });
    await expect(getTownSchool(taken.schoolId)).resolves.toStrictEqual({ status: "notFound" });

    // Beside an office's job cut down to classes, their other one still opens nobody's name inside.
    await setSettings(town.townId, { roles: { townOffice: { access: { classes: "see" } } } });

    await withinSchool(town.townId, (client) =>
      client
        .insert(tables.schoolRoles)
        .values({
          personId,
          reach: "network",
          role: "townOffice",
          startsAt: new Date("2026-01-01"),
        }),
    );

    await signInToSchool(helper);
    const { school } = await ready(getTownSchool(taken.schoolId));
    await setSettings(town.townId, { roles: {} });

    expect(school).toMatchObject({ here: { here: 15, of: 18 }, leaders: null });
  });

  it("lets go of a school that left the town", async () => {
    await silent.leave();
    await town.signIn();
    const { schools } = await ready(getTownSchools(town.townId));

    expect(schools.map(({ name }) => name)).toStrictEqual(["Lakeside", "Riverside"]);
    await expect(getTownSchool(silent.schoolId)).resolves.toStrictEqual({ status: "notFound" });
  });
});
