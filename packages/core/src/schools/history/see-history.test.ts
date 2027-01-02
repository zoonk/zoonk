import { foundRow, tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { saveHealthNote } from "../people/health-notes";
import { changeSchoolLook } from "../schools/school-look";
import { type HistoryKind, exportHistory, seeHistory } from "./see-history";
import { toShownChanges } from "./shown-changes";

const PAGE = 50;

describe("a school's history", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
    const { personId, schoolId } = world.home;

    await world.as("principal", async () => {
      await changeSchool(changeSchoolLook, { color: null, name: "Riverside School", schoolId });

      await changeSchool(saveHealthNote, {
        isAlert: true,
        kind: "allergy",
        personId,
        words: "Peanuts",
      });
    });
  });

  const read = async ({
    after = null,
    as = "principal",
    kind = null,
    name = "",
  }: { after?: string | null; as?: Persona; kind?: HistoryKind | null; name?: string } = {}) => {
    const { schoolId } = world.home;
    const seen = await world.as(as, () => askSchool(seeHistory, { after, kind, name, schoolId }));

    if (seen.status !== "ready") {
      throw new Error(`No history: ${seen.status}`);
    }

    return seen.data;
  };

  it("says who changed what, newest first, and keeps sealed words sealed", async () => {
    const { rows } = await read();

    expect(rows.slice(0, 2)).toMatchObject([
      {
        action: "change",
        actorName: "Paula Nadar",
        area: "health",
        // What it says is behind the second step, and stays there.
        changes: [],
        personName: "Ava Moss",
      },
      {
        actorName: "Paula Nadar",
        area: "settings",
        changes: [{ after: "Riverside School", before: "Riverside Middle School", isRole: false }],
      },
    ]);

    expect(JSON.stringify(rows)).not.toMatch(/Peanuts|allergy/u);
  });

  it("holds nothing of an area its reader may not see, in its rows, its kinds or its file", async () => {
    const town = await read({ as: "townOffice" });

    expect(new Set(town.rows.map(({ area }) => area))).toStrictEqual(new Set(["settings"]));
    expect(town.kinds).not.toContain("health");
    await expect(read({ as: "townOffice", kind: "health" })).resolves.toMatchObject({ rows: [] });
  });

  it("is found by kind, and by the name of whoever did it or whom it's about", async () => {
    const [health, ava, paula, nobody] = await Promise.all([
      read({ kind: "health" }),
      read({ name: "áva" }),
      read({ name: "nadar" }),
      read({ name: "zzz" }),
    ]);

    expect(health.rows.map(({ area }) => area)).toStrictEqual(["health"]);
    expect(ava.rows.every(({ personName }) => personName === "Ava Moss")).toBe(true);
    expect(paula.rows.length).toBeGreaterThan(1);
    expect(nobody.rows).toStrictEqual([]);
  });

  it("goes on past a page with nothing twice and nothing missed", async () => {
    const { schoolId } = world.home;

    await workInSchool(schoolId, ({ db }) =>
      db
        .insert(tables.schoolHistories)
        .values(
          Array.from({ length: 70 }, (_, index) => ({
            action: "change" as const,
            actorName: "Rule",
            actorRole: "",
            area: "marks",
            capability: "changeMark",
            targetId: schoolId,
            ...(index % 2 === 0 && { createdAt: new Date("2026-03-02T15:00:00Z") }),
          })),
        ),
    );

    const first = await read({ kind: "marks" });
    const second = await read({ after: first.rows.at(-1)?.id ?? null, kind: "marks" });

    expect(first).toMatchObject({ hasMore: true });
    expect(first.rows).toHaveLength(PAGE);
    expect(second).toMatchObject({ hasMore: false });
    expect(new Set([...first.rows, ...second.rows].map(({ id }) => id)).size).toBe(70);
  });

  it("gives a day's file by the school's own clock, and writes that it was taken", async () => {
    const { personId, schoolId } = world.home;

    // 23:30 on March 9 in Chicago, which is already March 10 in Greenwich.
    await workInSchool(schoolId, ({ db }) =>
      db
        .insert(tables.schoolHistories)
        .values({
          action: "see",
          actorName: "Late Reader",
          actorRole: "office",
          area: "people",
          capability: "seePerson",
          createdAt: new Date("2026-03-10T04:30:00Z"),
          personId,
          targetId: personId,
        })
        .returning()
        .then(foundRow),
    );

    const takeDay = (day: string) =>
      world.as("office", () => changeSchool(exportHistory, { day, schoolId }));

    const at = "2026-03-10T04:30:00.000Z";
    const what = ["Late Reader", "office", "see", "people", "seePerson", "Ava Moss"];

    await expect(takeDay("2026-03-09")).resolves.toMatchObject({
      data: { rows: [[at, ...what, "", "", ""]] },
    });

    await expect(takeDay("2026-03-10")).resolves.toMatchObject({ data: { rows: [] } });

    const { rows } = await read({ kind: "access" });

    expect(rows[0]).toMatchObject({ actorName: "Olga Rossi", area: "exports" });
  });

  it("shows only what reads by itself", () => {
    expect(
      toShownChanges(
        {
          alarm: "ringing",
          by: "0193c0de-0000-7000-8000-000000000001",
          mark: 4,
          questions: 2,
          role: "office",
          seen: true,
          words: "1.aa.bb.cc",
        },
        { alarm: "closed", by: null, mark: 5, role: "teacher", seen: false, words: "1.dd.ee.ff" },
      ),
    ).toStrictEqual([
      { after: 5, before: 4, isRole: false },
      { after: "teacher", before: "office", isRole: true },
    ]);

    expect(toShownChanges(null, { mark: 5 })).toStrictEqual([]);
  });
});
