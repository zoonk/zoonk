import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { changeSchool } from "../access/run-school-capability";
import { addRoundTests, changeRound, draftRound } from "../rounds/draft-round";
import { followRound } from "../rounds/follow-round";
import { giveRound } from "../rounds/give-round";
import {
  type SeededClass,
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededPersonId,
  seededSubjectId,
} from "../seed/seeded-ids";
import { writeSchool } from "../seed/write-school";
import { signInToSchool, signInWithSchoolSession } from "./sign-in";
import { ready } from "./test-school";
import { CHOICES, toWheelContent } from "./wheel-question";
import { withinSchool } from "./within-school";

const PLACE = { place: "US-TX", timeZone: "America/Chicago", year: 2026 } as const;

/** Between the first and the last day of what `giveRoundTo` gives. */
export const ROUND_DAY = "2026-09-15";
export const FIRST_DAY = "2026-09-14";
export const LAST_DAY = "2026-09-18";
export const DURING = new Date(`${ROUND_DAY}T15:00:00Z`);

/** One school of the town: its principal, and a teacher of its first class. */
async function addSchool({
  classes,
  name,
  parentKey,
}: {
  classes: readonly SeededClass[];
  name: string;
  parentKey: string;
}) {
  const key = randomUUID();

  const [principal, teacher] = await Promise.all([
    userFixture({ name: "Paula Nadar" }),
    userFixture({ name: "Marina Duarte" }),
  ]);

  const [first] = classes;

  const schoolId = await writeSchool({
    ...PLACE,
    classes,
    confirmed: true,
    contract: null,
    key,
    name,
    parentKey,
    staff: [
      { email: principal.email, name: ["Paula", "Nadar"], role: "principal" },
      { name: ["Carl", "Yoon"], role: "counselor" },
      {
        email: teacher.email,
        name: ["Marina", "Duarte"],
        place: { inClass: first?.name ?? "" },
        role: "teacher",
      },
    ],
  });

  const within = <T>(run: Parameters<typeof withinSchool<T>>[1]) => withinSchool(schoolId, run);

  return {
    asPrincipal: () => signInToSchool(principal),
    asStudent: (student: SeededName) =>
      signInWithSchoolSession({ personId: seededPersonId(key, student), schoolId }),
    asTeacher: () => signInToSchool(teacher),
    classId: (className: string) => seededClassId(key, className),
    /** Its copies of what an office gave, each by its class and grade. */
    copies: () =>
      within(async (client) => {
        const rows = await client.query.assignments.findMany({
          orderBy: { id: "asc" },
          where: { roundTestId: { isNotNull: true } },
          with: { classSubject: { with: { schoolClass: true } } },
        });

        return rows.map(({ classSubject, ...row }) => ({
          ...row,
          className: classSubject.schoolClass.name,
        }));
      }),
    enrollmentId: (student: SeededName) => seededEnrollmentId(key, student),
    /** It isn't in the town anymore, and has a plan of its own. */
    leave: async () => {
      await db
        .insert(tables.subscriptions)
        .values({
          periodEnd: new Date("2099-12-31"),
          periodStart: new Date("2020-01-01"),
          plan: "schoolAndLessons",
          provider: "zoonk",
          referenceId: schoolId,
          status: "active",
        });

      await db
        .update(tables.schools)
        .set({ parentId: null })
        .where(eq(tables.schools.id, schoolId));
    },
    personId: (student: SeededName) => seededPersonId(key, student),
    schoolId,
    subjectId: (className: string, subject: string) =>
      seededSubjectId(key, { name: className, subject }),
    within,
  };
}

export type TownSchool = Awaited<ReturnType<typeof addSchool>>;

/** A town with an office, whose schools are added one by one, and questions its sixth and seventh grades can be asked. */
export async function makeTown() {
  const key = randomUUID();
  const office = await userFixture({ name: "Tess Moreau" });

  const townId = await writeSchool({
    ...PLACE,
    classes: [],
    confirmed: true,
    key,
    kind: "network",
    name: "Alder Creek schools",
    staff: [
      {
        email: office.email,
        name: ["Tess", "Moreau"],
        place: { network: true },
        role: "townOffice",
      },
    ],
  });

  const { id: skillId } = await skillFixture();

  const items = await Promise.all(
    CHOICES.slice(1).map((_, right) =>
      itemFixture({
        content: toWheelContent({ right }),
        format: "multipleChoice",
        skillId,
        stage: "youngTeens",
      }),
    ),
  );

  const schoolIds = [townId];

  /** What the workflow does, for this town alone: the other tests' towns are owed theirs at the same time. */
  const follow = async (now = new Date()): Promise<void> => {
    const owed = await db.query.schoolDues.findMany({
      columns: { rowId: true, schoolId: true },
      where: { dueAt: { lte: now }, kind: "followRound", schoolId: { in: schoolIds } },
    });

    for (const one of owed) {
      // oxlint-disable-next-line no-await-in-loop -- One school after another, as a step does.
      await followRound({ ...one, now });
    }

    if (owed.length > 0) {
      await follow(now);
    }
  };

  const asks = items.map(({ id }) => ({ itemId: id }));

  return {
    addSchool: async (name: string, classes: readonly SeededClass[]) => {
      const school = await addSchool({ classes, name, parentKey: key });
      schoolIds.push(school.schoolId);
      return school;
    },
    asks,
    follow,
    /** Made by whoever is signed in, for math in these grades, and given. Its copies aren't made yet. */
    giveRoundTo: async (schoolId: string, gradeKeys: readonly string[] = ["6"]) => {
      const { roundId } = await ready(changeSchool(draftRound, { schoolId, title: "March test" }));
      const days = { firstDay: FIRST_DAY, kind: "days" as const, lastDay: LAST_DAY };
      const grades = gradeKeys.map((gradeKey) => ({ asks, gradeKey }));

      await ready(changeSchool(changeRound, { change: days, roundId }));
      await ready(changeSchool(addRoundTests, { grades, roundId, subjectKey: "math" }));
      await ready(changeSchool(giveRound, { roundId }));
      return roundId;
    },
    /** What's still to do of a round. Taking it, as the minute's check does, would take other files' schools' too. */
    owedOf: (roundId: string) =>
      db.query.schoolDues.findMany({
        columns: { dueAt: true, schoolId: true },
        where: { kind: "followRound", rowId: roundId },
      }),
    signIn: () => signInToSchool(office),
    /** The tests of a round, as its office's own records have them. */
    testsOf: (officeId: string, roundId: string) =>
      withinSchool(officeId, (client) =>
        client.query.roundTests.findMany({ orderBy: { gradeKey: "asc" }, where: { roundId } }),
      ),
    townId,
  };
}
