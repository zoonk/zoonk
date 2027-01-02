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

  it("goes out again within two minutes for a missing child, and after ten for the rest", async () => {
    const [missing, letter] = [randomUUID(), randomUUID()];
    const at = new Date("2001-02-01T12:00:00Z");

    await workInSchool(world.home.schoolId, async ({ db }) => {
      await oweSchoolWork(db, { dueAt: at, kind: "sendUrgent", rowId: missing });
      await oweSchoolWork(db, { dueAt: at, kind: "sendDelivery", rowId: letter });
    });

    // Taken by a worker that died, and looked for again by the check of each minute.
    const take = async (minutes: number) => {
      const now = new Date(at.getTime() + minutes * 60_000);

      const taken = await Promise.all(
        (["sendUrgent", "sendDelivery"] as const).map((kind) =>
          takeDueSchoolWork({ kind, limit: 10, now }),
        ),
      );

      return taken.flat().map(({ rowId }) => rowId);
    };

    await expect(take(0)).resolves.toStrictEqual([missing, letter]);
    await expect(take(1)).resolves.toStrictEqual([missing]);
    await expect(take(10)).resolves.toStrictEqual([missing, letter]);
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
