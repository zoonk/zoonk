import { eq, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { workInSchool } from "../access/work-in-school";
import { readInClassNow } from "./expected-students";

const [STARTS, ENDS] = [new Date("2027-08-23"), new Date("2028-06-02")];

describe("whom a class has now", () => {
  let world: SchoolWorld;

  const listAt = (now: string) =>
    workInSchool(world.home.schoolId, async ({ db, school }) => {
      const { classId } = world.home;
      const where = await readInClassNow({ classId, db, now: new Date(now), school });
      const found = await db.query.enrollments.findMany({ columns: { personId: true }, where });
      return found.map(({ personId }) => personId);
    });

  const leave = (endsOn: string) =>
    workInSchool(world.home.schoolId, ({ db }) =>
      db
        .update(tables.enrollments)
        .set({ endsOn: new Date(endsOn), whyEnded: "left" })
        .where(eq(tables.enrollments.personId, world.home.personId)),
    );

  beforeAll(async () => {
    world = await makeSchoolWorld();

    await workInSchool(world.home.schoolId, async ({ db }) => {
      await db.update(tables.schoolYears).set({ endsOn: ENDS, startsOn: STARTS });
      await db.update(tables.enrollments).set({ startsOn: STARTS });
    });
  });

  it("is whoever is coming, for a teacher who gets ready before the first day", async () => {
    await expect(listAt("2027-08-18T16:00:00Z")).resolves.toContain(world.home.personId);
  });

  it("never has a child who left, so no message about the class reaches their family", async () => {
    await leave("2027-08-20");

    await expect(listAt("2027-08-21T16:00:00Z")).resolves.not.toContain(world.home.personId);

    await leave("2028-06-02");

    await expect(listAt("2028-06-10T16:00:00Z")).resolves.not.toContain(world.home.personId);
  });
});
