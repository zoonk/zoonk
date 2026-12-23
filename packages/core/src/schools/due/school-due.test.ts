import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { workInSchool } from "../access/work-in-school";
import { finishSchoolWork, oweSchoolWork, takeDueSchoolWork } from "./school-due";

/** Far enough back that no other test's work is due before it. */
const NOW = new Date("2001-03-01T12:00:00Z");
const LATER = new Date("2001-03-01T12:11:00Z");

describe("work a school owes", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  it("is taken once by two sweeps, again when it dies, and never after it's done", async () => {
    const { schoolId } = world.home;
    const rows = Array.from({ length: 6 }, () => randomUUID());

    await workInSchool(schoolId, async ({ db }) => {
      for (const rowId of [...rows, ...rows]) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await oweSchoolWork(db, { dueAt: NOW, kind: "tellAbsence", rowId });
      }
    });

    const taken = await Promise.all(
      Array.from({ length: 4 }, () =>
        takeDueSchoolWork({ kind: "tellAbsence", limit: 4, now: NOW }),
      ),
    );

    const ids = taken.flat().map(({ rowId }) => rowId);

    expect(new Set(ids)).toStrictEqual(new Set(rows));
    expect(ids).toHaveLength(rows.length);
    expect(taken.flat()[0]).toMatchObject({ kind: "tellAbsence", schoolId, tries: 1 });

    await workInSchool(schoolId, ({ db }) =>
      finishSchoolWork(db, { kind: "tellAbsence", rowId: rows[0] ?? "" }),
    );

    const again = await takeDueSchoolWork({ kind: "tellAbsence", limit: 10, now: LATER });

    expect(new Set(again.map(({ rowId }) => rowId))).toStrictEqual(new Set(rows.slice(1)));
  });

  it("isn't owed when the change that owed it is undone", async () => {
    const rowId = randomUUID();

    await expect(
      workInSchool(world.home.schoolId, async ({ db }) => {
        await oweSchoolWork(db, { dueAt: NOW, kind: "tellAbsence", rowId });
        throw new Error("The roll wasn't saved");
      }),
    ).rejects.toThrow("The roll wasn't saved");

    const taken = await takeDueSchoolWork({ kind: "tellAbsence", limit: 10, now: NOW });

    expect(taken.map((work) => work.rowId)).not.toContain(rowId);
  });
});
